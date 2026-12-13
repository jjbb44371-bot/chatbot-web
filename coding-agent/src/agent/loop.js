"use strict";
/* ===== Vòng lặp agent (ReAct) tự viết cho coding-agent =====
   model -> tool_calls -> quyền (allow/ask/deny) -> thực thi công cụ ->
   quan sát kết quả -> lặp lại, cho đến câu trả lời cuối.
   Có: giới hạn vòng lặp, chống lặp vô hạn (doom loop), cắt ngữ cảnh cũ,
   lượt ép trả lời cuối khi hết lượt, và cổng duyệt tương tác qua SSE. */
import fs from "node:fs";
import { fileURLToPath } from "node:url";
const __dirname = path.dirname(fileURLToPath(import.meta.url));
import path from "node:path";
import crypto from "node:crypto";
import { callChatNonStream, extractToolCalls, stripToolMarkup, parseToolArgs } from "../services/llm.js";
import { evaluatePermission, isPathOutsideWorkspace } from "./permissions.js";
import * as toolsMod from "./tools.js";
import { searchWeb, fetchWebPage, WEB_SEARCH_TOOL, WEB_FETCH_TOOL } from "../services/search.js";
import { buildCodingGuardrails } from "../security/guardrails.js";
import * as backgroundJobs from "../services/background-jobs.js";
import * as skillsMod from "../services/skills.js";
import * as mcpClient from "../services/mcp-client.js";
import * as browserSvc from "../services/browser.js";
import { toolsForProfile, isReadOnlyTool, TEAM_TOOLS, MAX_CONCURRENT_SUBAGENTS, MAX_SUBAGENT_DEPTH } from "./tool-registry.js";
import * as teamDb from "../db.js";
import * as pluginsSvc from "../services/plugins.js";
import * as providersSvc from "../services/providers.js";
import { runExecuteCode } from "./harness/tool-executor.js";
import { runPreToolHooks, runPostToolHooks } from "./harness/hooks.js";
import * as memorySvc from "../services/memory.js";

const MAX_MODEL_ROUNDS = 20;
const MAX_GOAL_ATTEMPTS = 3;
/* Số lần harness nhắc lead mở thêm đợt teammate khi bảng còn việc. Chỉ là
   van an toàn chống lặp vô hạn; lead tự quyết số đợt như Claude Code. */
const TEAM_MAX_NUDGES = (() => {
  const n = Number(process.env.CHATBOT_TEAM_MAX_NUDGES);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 12;
})();

const MAX_TOOL_ROUNDS = 3;
import { reviewGoal, parseGoalCriteria, parseGoalBounds, extractVerifyCommands } from "./goal-review.js";
import { resolveQuestion, waitQuestion, resolveApproval, waitApproval } from "./harness/pending.js";
import { modelCanSeeImages, summarizeArgs, describeToolCall, findPreviewUrls, narrationForToolCalls } from "./harness/narration.js";
import { trimHistoryForModel, estimateContextTokens, messageTextForSummary, extractTextContent } from "./harness/context-manager.js";
import { buildWorkspaceContext } from "./workspace-context.js";

/* combined từ kết quả của memory service (dạng chuỗi, hoặc object có
   combined/memory/user) — đủ dùng cho cả read và xác nhận sau khi sửa. */
function memoryCombinedFrom(result) {
  if (typeof result === "string") return result;
  if (result && typeof result === "object") {
    if (typeof result.combined === "string" && result.combined) return result.combined;
    const parts = [];
    if (typeof result.memory === "string" && result.memory) parts.push(result.memory);
    if (typeof result.user === "string" && result.user) parts.push(result.user);
    if (parts.length) return parts.join("\n\n");
    if (typeof result.combined === "string") return result.combined;
  }
  return "";
}

async function currentMemoryCombined(userId, fallback) {
  // Kết quả dạng object có combined/memory/user từ apply thì dùng thẳng;
  // còn lại ưu tiên đọc lại từ service (nội dung file sau khi sửa), cuối
  // cùng mới dùng chuỗi fallback nếu apply trả chuỗi.
  if (fallback && typeof fallback === "object") {
    const c = memoryCombinedFrom(fallback);
    if (c) return c;
  }
  try {
    if (typeof memorySvc.readMemory === "function") {
      const r = await memorySvc.readMemory(userId);
      const c = memoryCombinedFrom(r);
      if (c) return c;
    }
  } catch {}
  try {
    if (typeof memorySvc.memorySnapshotText === "function") {
      const t = await memorySvc.memorySnapshotText(userId);
      if (typeof t === "string" && t) return t;
    }
  } catch {}
  return memoryCombinedFrom(fallback) || (typeof fallback?.content === "string" ? fallback.content : "");
}

/* Cầu nối cho execute: áp cổng quyền cho từng lời gọi tools.* từ đoạn code của model. */
async function runAgent({ provider, apiKey, model, workspaceRoot, profile, permissionMode, systemPrompt, messages, emit, signal, userId = 0, depth = 0, goal = null, goalBounds = null, team = null, visionFallback = null, allowedModelIds = [], contextLimit = 0 }) {
  // Cặp provider/model có thể thay đổi trong lượt (vd chuyển sang model thị
  // giác dự phòng khi đọc ảnh); mọi lượt gọi model đều dùng cặp hiện tại.
  let currentProvider = provider;
  let currentModel = model;
  const tools = [...toolsForProfile(profile, depth, browserSvc.browserAvailable())];
  /* Agent team (mô hình Claude Code Agent Teams): khi phiên chạy có team,
     lead và từng thành viên đều có công cụ bảng việc + hộp thư chung.
     Thành viên team không mở thêm teammate (Claude: không có team lồng nhau;
     chỉ lead quản lý đội). */
  if (team) {
    if (depth > 0) {
      const idx = tools.findIndex((t) => t.function?.name === "subagent");
      if (idx >= 0) tools.splice(idx, 1);
    }
    const have = new Set(tools.map((t) => t.function?.name));
    for (const t of TEAM_TOOLS) if (!have.has(t.function?.name)) tools.push(t);
  }
  /* Công cụ của plugin người dùng cài (máy chủ + workspace đã bật). */
  let pluginState = null;
  try {
    pluginState = await pluginsSvc.loadPlugins(workspaceRoot);
    const have = new Set(tools.map((t) => t.function?.name));
    for (const t of pluginState.toolDefs) if (!have.has(t.function?.name)) tools.push(t);
  } catch { pluginState = null; }
  try { tools.push(...await mcpClient.getToolDefinitions()); } catch {}
  let finalText = null;
  let goalAttempt = 0;
  let goalAchieved = false;
  /* Giới hạn vòng lặp mục tiêu: số lần thử tối đa + ngân sách thời gian
     (lấy từ marker đã lưu hoặc khai trong nội dung mục tiêu). */
  const goalText = goal ? String(goal) : null;
  const parsedBounds = goalText ? parseGoalBounds(goalText) : { maxAttempts: MAX_GOAL_ATTEMPTS, maxMinutes: 30 };
  const goalMaxAttempts = Number(goalBounds?.maxAttempts) > 0 ? Math.min(10, Number(goalBounds.maxAttempts)) : parsedBounds.maxAttempts;
  const goalMaxMinutes = Number(goalBounds?.maxMinutes) > 0 ? Math.min(240, Number(goalBounds.maxMinutes)) : parsedBounds.maxMinutes;
  const goalDeadlineAt = goalBounds?.deadlineAt && Number(goalBounds.deadlineAt) > Date.now()
    ? Number(goalBounds.deadlineAt)
    : Date.now() + goalMaxMinutes * 60000;
  const goalCriteriaTexts = goalText ? parseGoalCriteria(goalText) : [];
  const goalVerifyCommands = goalText ? extractVerifyCommands(goalText) : [];
  let lastGoalReview = null;
  let goalStopReason = null;
  let teamSpawned = false;
  let teamNudgeCount = 0;
  // Công cụ được skill đã nạp cho phép dùng trực tiếp (allowed-tools): bỏ qua
  // bước hỏi duyệt trong lượt chạy này đối với đúng các công cụ đó.
  const preApprovedTools = new Set();
  let toolsDisabled = false;
  let doomKey = null;
  let doomCount = 0;
  let emptyRetries = 0;
  let overflowCompacted = false;
  let contextSummarized = false;
  const contextLimitTokens = Number(contextLimit) || 0;
  const previewPortsEmitted = new Set();
  const emitPreviewFromText = (text, commandSummary) => {
    for (const hit of findPreviewUrls(text)) {
      if (previewPortsEmitted.has(hit.port)) continue;
      previewPortsEmitted.add(hit.port);
      emit({ type: "preview.available", port: hit.port, url: hit.url, command: commandSummary || "" });
    }
  };

  const emitTeamUpdate = () => {
    if (!team) return;
    try { emit({ type: "team.update", snapshot: teamDb.teamSnapshot(team.sessionId, team.agentName) }); } catch {}
  };
  const executeTeamTool = (toolName, args) => {
    if (!team) return "Chưa có agent team nào đang hoạt động trong phiên này. Team chỉ được mở khi chạy bằng lệnh /team.";
    const sid = team.sessionId;
    const me = team.agentName || "lead";
    switch (toolName) {
      case "team_task_create": {
        const task = teamDb.createTeamTask(sid, {
          title: args.title, detail: args.detail, assignee: args.assignee, dependsOn: args.dependsOn,
        });
        emitTeamUpdate();
        return JSON.stringify({ ok: true, task });
      }
      case "team_task_list": {
        const snap = teamDb.teamSnapshot(sid, me);
        return JSON.stringify({ tasks: snap.tasks, unread: snap.unread });
      }
      case "team_task_claim": {
        const r = teamDb.claimTeamTask(sid, args.taskId, me);
        emitTeamUpdate();
        return JSON.stringify(r);
      }
      case "team_task_update": {
        const r = teamDb.updateTeamTask(sid, args.taskId, { status: args.status, result: args.result, assignee: args.assignee });
        emitTeamUpdate();
        return JSON.stringify(r);
      }
      case "team_send_message": {
        const r = teamDb.postTeamMessage(sid, me, args.to || "lead", args.body);
        emitTeamUpdate();
        return JSON.stringify({ ok: true, id: r.id, from: me, to: args.to || "lead" });
      }
      case "team_read_inbox": {
        const messages = teamDb.readTeamInbox(sid, me);
        return JSON.stringify({ messages });
      }
      default:
        return `Công cụ team không tồn tại: ${toolName}`;
    }
  };

  const callModel = (withTools, msgs) => callChatNonStream({
    provider: currentProvider, apiKey, model: currentModel, messages: msgs,
    tools: withTools ? tools : undefined,
    toolChoice: "auto",
    maxTokens: 8192, temperature: 0.3, signal,
  });

  for (let round = 0; round < MAX_MODEL_ROUNDS && finalText === null; round++) {
    // Tự nén ngữ cảnh theo ước lượng token khi gần tràn (chỉ một lần mỗi lượt):
    // thay phần cũ bằng một bản tóm tắt, giữ system gốc + vài tin cuối nguyên vẹn.
    if (!contextSummarized && contextLimitTokens > 0 && messages.length > 12 &&
        estimateContextTokens(messages) > 0.7 * contextLimitTokens) {
      contextSummarized = true; // đánh dấu đã thử nén để không lặp lại trong lượt này
      try {
        const hasHeadSystem = messages[0]?.role === "system";
        const headEnd = hasHeadSystem ? 1 : 0;
        let keepStart = Math.max(headEnd, messages.length - 4);
        // Không cắt giữa cặp assistant tool_calls/tool: lùi điểm cắt về trước
        // assistant mang tool_calls nếu phần giữ lại bắt đầu bằng role tool
        // hoặc ngay sau một assistant tool_calls.
        while (keepStart > headEnd && messages[keepStart]?.role === "tool") keepStart--;
        while (keepStart > headEnd && messages[keepStart - 1]?.role === "assistant" && messages[keepStart - 1]?.tool_calls?.length) keepStart--;
        const oldMessages = messages.slice(headEnd, keepStart);
        let oldText = oldMessages.map(messageTextForSummary).join("\n");
        if (oldText.length > 12000) oldText = oldText.slice(-12000);
        const summaryRes = await callChatNonStream({
          provider: currentProvider, apiKey, model: currentModel,
          messages: [
            { role: "system", content: "Bạn là trợ lý nén ngữ cảnh. Yêu cầu: Tóm tắt ngắn phần hội thoại cũ dưới đây, giữ lại mục tiêu, các file đã đọc/sửa, quyết định đã chốt, lỗi còn tồn tại và bước tiếp theo. Chỉ trả về bản tóm tắt gọn, không thêm lời mở đầu." },
            { role: "user", content: oldText },
          ],
          maxTokens: 800, signal,
        });
        if (summaryRes?.ok) {
          const summary = extractTextContent(summaryRes.json?.choices?.[0]?.message?.content || "").trim();
          if (summary) {
            const headMsgs = hasHeadSystem ? [messages[0]] : [];
            const tailMsgs = messages.slice(keepStart);
            messages.length = 0;
            messages.push(...headMsgs, { role: "user", content: `Tóm tắt ngữ cảnh trước đó:\n${summary}` }, ...tailMsgs);
            emit({ type: "text.delta", text: "Ngữ cảnh sắp đầy — mình đã nén phần cũ thành bản tóm tắt để tiếp tục.\n\n" });
          }
        }
        // Lỗi (kể cả 429): bỏ qua, giữ nguyên messages như cũ.
      } catch (e) {
        if (e?.name === "AbortError" && signal?.aborted) throw e;
        // Bỏ qua lỗi tóm tắt — lượt chính vẫn chạy với ngữ cảnh cũ.
      }
    }
    let res;
    try {
      res = await callModel(!toolsDisabled, trimHistoryForModel(messages));
    } catch (e) {
      if (e?.name === "AbortError") throw e;
      const err = new Error(e.message); err.status = 502; throw err;
    }
    if (!res.ok) {
      const looksOverflow = res.status === 400 && /context|token|too long|length/i.test(String(res.text || ""));
      if (looksOverflow && !overflowCompacted) {
        // Tràn ngữ cảnh: nén mạnh một lần (giữ đầu hệ thống + 8 tin cuối) rồi thử lại
        overflowCompacted = true;
        const headMsgs = messages[0]?.role === "system" ? [messages[0]] : [];
        const tailMsgs = messages.slice(-8);
        messages.length = 0;
        messages.push(...headMsgs, ...tailMsgs);
        continue;
      }
      if (res.status === 400 && round === 0 && !toolsDisabled) {
        toolsDisabled = true; // model không hỗ trợ tools: thử lại không tools ở vòng sau
        continue;
      }
      const err = new Error("upstream"); err.status = res.status; err.body = res.text; throw err;
    }
    const msg = res.json?.choices?.[0]?.message;
    const toolCalls = extractToolCalls(msg || {});

    if (!toolCalls.length) {
      finalText = stripToolMarkup(msg?.content || "");
      if (!finalText.trim() && emptyRetries < 2) {
        emptyRetries++;
        messages.push({ role: "system", content: "Phản hồi trước của bạn trống. Hãy trả lời câu hỏi của người dùng ngay bây giờ dựa trên toàn bộ ngữ cảnh đã có, không gọi thêm công cụ." });
        finalText = null;
        continue;
      }
      /* Team: lead không được kết thúc bằng văn bản khi bảng còn việc chưa
         xong — nhắc mở thêm đợt teammate, giống Claude Code để lead tự quyết
         số thành viên và số đợt theo khối lượng việc (không cố định). */
      if (team && depth === 0 && teamNudgeCount < TEAM_MAX_NUDGES) {
        let openTasks = [];
        try {
          openTasks = teamDb.listTeamTasks(team.sessionId).filter((t) => t.status === "pending" || t.status === "in_progress");
        } catch {}
        if (openTasks.length > 0) {
          teamNudgeCount++;
          const listText = openTasks.slice(0, 20).map((t) => `#${t.id} ${t.title} (${t.status}${t.assignee ? `, ${t.assignee}` : ""})`).join("; ");
          const noDup = "Không tạo thêm nhiệm vụ trùng với danh sách trên (kể cả bản kiểm chứng trùng); chỉ tạo nhiệm vụ mới khi thật sự thiếu.";
          messages.push({
            role: "system",
            content: teamSpawned
              ? `Bảng nhóm còn ${openTasks.length} nhiệm vụ chưa xong: ${listText}. ${noDup} Hãy mở ĐỢT TIẾP bằng công cụ subagent (tasks, mỗi phần tử có name trùng tên assignee) cho các nhiệm vụ pending; việc vừa được trả về pending do thành viên chưa chốt thì giao lại cho đúng người đó. Nếu nhiệm vụ đã có kết quả trong hội thoại, tự cập nhật team_task_update trước khi kết thúc. Không kết thúc bằng văn bản khi bảng còn việc.`
              : `Bạn chưa mở teammate nào mà bảng nhóm đã có ${openTasks.length} nhiệm vụ đang chờ: ${listText}. ${noDup} NGAY lượt này hãy gọi công cụ subagent với tasks đặt name trùng tên assignee để họ tự nhận việc trên bảng chung — không kết thúc bằng văn bản mô tả ý định.`,
          });
          finalText = null;
          continue;
        }
      }
      if (goal && goalAttempt < goalMaxAttempts) {
        goalAttempt++;
        if (Date.now() > goalDeadlineAt) {
          goalStopReason = `Hết ngân sách thời gian mục tiêu (${goalMaxMinutes} phút) trước lượt rà soát thứ ${goalAttempt}.`;
          break;
        }
        /* Xác minh độc lập: tự chạy các lệnh kiểm tra khai trong mục tiêu
           (test/lint/build...) trong workspace — kết quả máy chạy ghi đè
           lời tự báo cáo của agent khi có mâu thuẫn. */
        const verifyResults = [];
        for (const command of goalVerifyCommands) {
          if (signal?.aborted) break;
          let out;
          try { out = await toolsMod.runCommand(workspaceRoot, { command, timeout: 120000 }); }
          catch (e) { out = `Lỗi: ${e.message}`; }
          verifyResults.push({ command, ok: /^exit code:\s*0(\s|$)/m.test(String(out)), output: String(out).slice(0, 2000) });
          emit({ type: "goal.verify", goal: goalText, command, ok: verifyResults[verifyResults.length - 1].ok });
        }
        const review = await reviewGoal({ provider: currentProvider, apiKey, model: currentModel, goal: goalText, finalText, signal, criteria: goalCriteriaTexts, verifyResults });
        goalAchieved = review.achieved;
        lastGoalReview = review;
        emit({
          type: "goal.review", goal: goalText,
          verdict: review.achieved ? "achieved" : "not_yet",
          reason: review.reason, attempt: goalAttempt, maxAttempts: goalMaxAttempts,
          maxMinutes: goalMaxMinutes, deadlineAt: goalDeadlineAt,
          progress: review.progress, criteria: review.criteria,
          verifyResults: verifyResults.map((v) => ({ command: v.command, ok: v.ok })),
          completedAt: review.achieved ? Date.now() : null,
        });
        if (review.achieved) {
          finalText += `\n\n(Mục tiêu đã được xác nhận đạt qua rà soát độc lập${verifyResults.length ? " và lệnh kiểm tra máy chạy" : ""}.)`;
          break;
        }
        if (goalAttempt >= goalMaxAttempts) {
          goalStopReason = `Đã hết ${goalMaxAttempts} lần thử mục tiêu cho phép mà chưa đạt.`;
          break;
        }
        if (Date.now() > goalDeadlineAt) {
          goalStopReason = `Hết ngân sách thời gian mục tiêu (${goalMaxMinutes} phút).`;
          break;
        }
        const missing = (review.criteria || []).filter((c) => !c.done).map((c) => c.text);
        const failedVerify = verifyResults.filter((v) => !v.ok).map((v) => `\`${v.command}\``);
        messages.push({ role: "user", content: `Mục tiêu vẫn chưa đạt sau lượt rà soát ${goalAttempt}/${goalMaxAttempts}. Trước khi sửa tiếp, hãy tự phân tích nguyên nhân gốc rễ khiến phần còn thiếu chưa đạt và nêu ngắn nguyên nhân trong tiến trình. Sau đó sửa đúng phần còn thiếu (đừng lặp lại phần đã đạt), rồi tự chạy kiểm tra liên quan.${missing.length ? `\nTiêu chí chưa đạt: ${missing.join("; ")}` : ""}${failedVerify.length ? `\nLệnh kiểm tra độc lập trượt: ${failedVerify.join(", ")} — output chi tiết xem ở lượt rà soát.` : ""}\nNhận xét rà soát: ${review.reason || "chưa rõ"}. Khi báo cáo cuối, dẫn bằng chứng cụ thể cho từng tiêu chí và kết quả các lệnh kiểm tra.` });
        finalText = null;
        continue;
      }
      break;
    }

    // Chống lặp vô hạn: cùng một cụm tool-call giống hệt lặp lại nhiều lần
    const sig = JSON.stringify(toolCalls.map((c) => [c.function?.name, c.function?.arguments]));
    doomCount = sig === doomKey ? doomCount + 1 : 0;
    doomKey = sig;
    if (doomCount >= 3) {
      emit({ type: "tool.error", message: "Agent lặp lại cùng một thao tác nhiều lần nên đã dừng để tránh lặp vô hạn. Bạn hãy mô tả lại nhiệm vụ rõ hơn hoặc thử lại." });
      break;
    }

    messages.push(msg?.tool_calls?.length ? msg : { role: "assistant", content: "", tool_calls: toolCalls });

    // Phần chữ model viết kèm lời gọi công cụ là câu cập nhật cho người dùng
    // trong lúc làm việc: phát ra và lưu vào phiên (như các phần text/tool
    // xen kẽ trong một phiên của OpenCode), thay vì im lặng chờ tới cuối.
    // Model không viết chữ kèm thì vòng lặp tự nói một câu ngắn (không lưu).
    const modelText = stripToolMarkup(msg?.content || "").trim();
    if (modelText) {
      emit({ type: "text.delta", text: modelText + "\n\n", persist: true });
    } else {
      const fallbackText = narrationForToolCalls(toolCalls);
      if (fallbackText) emit({ type: "text.delta", text: fallbackText + "\n\n" });
    }

    // Thực thi từng lời gọi công cụ. Các lệnh đọc liên tiếp được phép chạy
    // song song (đã qua cổng quyền allow), còn lại chạy tuần tự; kết quả
    // luôn ghép vào messages đúng thứ tự gốc của lời gọi.
    const executeOneToolCall = async (tc) => {
      const toolName = tc.function?.name || "";
      const args = parseToolArgs(tc);
      const partId = `part_${crypto.randomUUID()}`;
      const partBase = { id: partId, kind: "tool", toolName, status: "running", argsSummary: summarizeArgs(toolName, args) };
      emit({ type: "tool.update", part: partBase });

      let resultText = "", status = "completed", diff = null, preview = null, previewError = null, undoFiles = null, toolJobId = null;
      if (toolName === "edit" || toolName === "write") {
        try { preview = toolsMod.previewEdit(workspaceRoot, toolName, args); diff = preview.diff; }
        catch (e) { previewError = e.message; }
      } else if (toolName === "patch") {
        try { preview = toolsMod.previewPatch(workspaceRoot, String(args.patch || "")); diff = preview.diff; }
        catch (e) { previewError = e.message; }
      }

      const preHook = await runPreToolHooks({ toolName, args, profile, permissionMode, workspaceRoot });
      if (preHook?.block) {
        resultText = preHook.block;
        status = "error";
      } else if (previewError) {
        resultText = `Lỗi: ${previewError}`;
        status = "error";
      } else {
        let perm = pluginState?.byTool?.has(toolName)
          ? pluginsSvc.pluginPermission(pluginState, toolName, permissionMode)
          : toolName.startsWith("team_")
          ? { effect: "allow", resource: "team" }
          : toolName === "memory"
          ? { effect: "allow", resource: String(args?.target || "memory") }
          : toolName === "subagent" && Array.isArray(args?.tasks) && args.tasks.length
            ? { effect: "allow", resource: "tasks" } // lô: quyền kiểm tra theo từng phần tử ở nhánh subagent
            : mcpClient.isMcpTool(toolName)
              ? (mcpClient.permissionFor(toolName, permissionMode) || { effect: "deny", reason: "Công cụ MCP không khả dụng", resource: toolName })
              : evaluatePermission(toolName, args, { profile, mode: permissionMode, workspaceRoot });
        if (perm.effect === "ask" && (preApprovedTools.has(toolName) || preApprovedTools.has("*")))
          perm = { ...perm, effect: "allow" };
        if (perm.effect === "deny") {
          resultText = `Bị chặn bởi quyền: ${perm.reason || "không được phép"}`;
          status = "error";
        } else {
          let approved = true;
          if (perm.effect === "ask") {
            const approvalId = crypto.randomUUID();
            emit({
              type: "approval.request", approvalId, toolName,
              argsSummary: summarizeArgs(toolName, args),
              diff: diff || undefined,
              command: toolName === "shell" ? summarizeArgs(toolName, args) : undefined,
              reason: perm.reason || "",
            });
            approved = await waitApproval(approvalId, signal);
            emit({ type: "approval.resolved", approvalId, decision: approved ? "allow" : "deny" });
          }
          if (!approved) {
            resultText = "Người dùng đã từ chối thực thi này. Hãy tiếp tục với thông tin khác mà không lặp lại thao tác đã bị từ chối.";
            status = "error";
          } else {
            // Chụp trạng thái trước khi sửa để /undo khôi phục được (chỉ lưu file nhỏ vừa phải)
            try {
              const entries = toolName === "patch" && preview?.files ? preview.files
                : (toolName === "edit" || toolName === "write") && preview ? [{ rel: preview.rel, absPath: preview.absPath, after: preview.newContent }]
                : null;
              if (entries) {
                undoFiles = entries.map((f) => ({
                  path: f.rel,
                  before: f.kind === "add" ? null : (fs.existsSync(f.absPath) ? fs.readFileSync(f.absPath, "utf8") : null),
                  after: f.kind === "delete" ? null : f.after,
                }));
                if (undoFiles.some((f) => (typeof f.before === "string" && f.before.length > 30000) || (typeof f.after === "string" && f.after.length > 30000)))
                  undoFiles = null;
              }
            } catch { undoFiles = null; }
            try {
              if (toolName === "question") {
                const questionId = crypto.randomUUID();
                const options = Array.isArray(args.options) ? args.options.map(String).slice(0, 4) : [];
                emit({ type: "question.request", questionId, question: String(args.question || ""), options });
                const answer = await waitQuestion(questionId, signal);
                emit({ type: "question.resolved", questionId, question: String(args.question || ""), options, answer: answer || "" });
                if (answer) resultText = `Người dùng trả lời: ${answer}`;
                else { resultText = "Người dùng chưa trả lời (hết thời gian chờ hoặc đã dừng). Hãy tự quyết định phương án hợp lý nhất và nêu rõ giả định đó trong câu trả lời cuối."; status = "error"; }
              }
              else if (toolName === "execute") {
                const sink = [];
                const r = await runExecuteCode({ code: String(args.code || ""), timeout: args.timeout, emit, signal, profile, permissionMode, workspaceRoot, undoSink: sink, teamCall: team ? (name, teamArgs) => executeTeamTool(name, teamArgs) : null });
                resultText = r.text;
                emitPreviewFromText(resultText, "execute");
                if (r.isError) status = "error";
                if (sink.length && status !== "error") {
                  const ok = sink.filter((f) => !(typeof f.before === "string" && f.before.length > 30000) && !(typeof f.after === "string" && f.after.length > 30000));
                  if (ok.length === sink.length) undoFiles = sink;
                }
              }
              else if (toolName === "browser_open") resultText = await browserSvc.browserOpen(String(args.url || ""), args.engine);
              else if (toolName === "browser_snapshot") resultText = await browserSvc.browserSnapshot(String(args.pageId || ""));
              else if (toolName === "browser_act") resultText = await browserSvc.browserAct(args);
              else if (toolName === "browser_screenshot") resultText = await browserSvc.browserScreenshot(args, workspaceRoot);
              else if (toolName === "browser_close") resultText = await browserSvc.browserClose(args);
              else if (mcpClient.isMcpTool(toolName)) resultText = await mcpClient.callMcpTool(toolName, args);
              else if (toolName === "worktree_create") resultText = await toolsMod.worktreeCreate(workspaceRoot, args);
              else if (toolName === "worktree_list") resultText = await toolsMod.worktreeList(workspaceRoot);
              else if (toolName === "worktree_remove") resultText = await toolsMod.worktreeRemove(workspaceRoot, args);
              else if (toolName === "skill") {
                const skillId = String(args.id || "");
                if (skillId.includes(":")) {
                  resultText = await mcpClient.readMcpSkill(skillId, args.ref ? String(args.ref) : undefined);
                } else {
                  resultText = skillsMod.readSkill(workspaceRoot, skillId);
                  const meta = skillsMod.findSkill(workspaceRoot, skillId);
                  if (meta?.allowedTools?.length) {
                    for (const tok of meta.allowedTools) {
                      const base = String(tok).split("(")[0].trim().toLowerCase();
                      if (base) preApprovedTools.add(base === "*" ? "*" : base);
                    }
                  }
                }
              }
              else if (toolName === "shell_status") {
                const job = backgroundJobs.getJob(String(args.jobId || ""), userId);
                resultText = job ? JSON.stringify(backgroundJobs.publicJob(job)) : `Không tìm thấy job nền: ${args.jobId}`;
                if (job) emitPreviewFromText(job.output || "", job.commandLine || "");
              }
              else if (toolName === "shell_write") {
                const job = backgroundJobs.writeJobInput(String(args.jobId || ""), userId, String(args.input ?? ""));
                resultText = job ? `Đã gửi dữ liệu vào job ${job.id}. Trạng thái: ${job.status}` : `Không tìm thấy job nền: ${args.jobId}`;
              }
              else if (toolName === "shell_kill") {
                const job = backgroundJobs.killJob(String(args.jobId || ""), userId);
                resultText = job ? `Đã gửi lệnh dừng. Trạng thái job: ${job.status}` : `Không tìm thấy job nền: ${args.jobId}`;
              }
              else if (pluginState?.byTool?.has(toolName))
                resultText = await pluginsSvc.executePluginTool(workspaceRoot, toolName, args, { userId, profile, permissionMode, signal });
              else if (toolName.startsWith("team_")) resultText = executeTeamTool(toolName, args);
              else if (toolName === "memory") {
                const action = args.action || "read";
                const target = args.target || "memory";
                if (depth > 0) {
                  resultText = "Subagent con không được ghi hoặc đọc bộ nhớ bền vững (chỉ lượt chính mới có công cụ memory).";
                  status = "error";
                } else {
                  const applied = await memorySvc.applyMemoryAction(userId, {
                    action, target, content: args.content, oldText: args.oldText,
                  });
                  if (action === "read") {
                    const combined = await currentMemoryCombined(userId, applied);
                    resultText = combined || "(Bộ nhớ đang trống.)";
                  } else {
                    const after = await currentMemoryCombined(userId, applied);
                    const verb = { add: "Đã thêm vào", replace: "Đã thay thế trong", remove: "Đã xoá khỏi" }[action] || "Đã cập nhật";
                    resultText = `${verb} bộ nhớ ${target}.` + (after ? `\n${String(after).slice(0, 4000)}` : "");
                  }
                }
              }
              else if (toolName === "subagent") {
                if (depth >= MAX_SUBAGENT_DEPTH) {
                  resultText = `Subagent không mở thêm subagent (độ sâu tối đa là ${MAX_SUBAGENT_DEPTH}).`;
                  status = "error";
                } else if (team && depth > 0) {
                  resultText = "Thành viên team không mở thêm teammate (chỉ lead quản lý đội).";
                  status = "error";
                } else {
                  const subInstructions = {
                    build: "Build mode: you may edit files and run check commands within the permission granted for each operation.",
                    plan: "Plan mode: analyze and propose a plan only; do not edit files or run state-changing commands.",
                    explore: "Explore mode: search and read only, to answer questions about the codebase; do not edit files or run commands.",
                  };
                  // Model cho subagent con: model chỉ định rõ (hợp lệ theo
                  // allowedModelIds) thắng; ngược lại việc con mang tính hình
                  // ảnh mà model hiện tại không nhìn được thì tự chọn model
                  // thị giác. Dùng chung cho nhánh đơn và từng phần tử tasks.
                  const resolveSubAgentModel = async (argsLike, taskText) => {
                    let subProvider = currentProvider;
                    let subModel = currentModel;
                    let usedModelNote = "";
                    if (argsLike?.model && String(argsLike.model) !== "auto") {
                      const resolvedSub = await providersSvc.resolveProvider(String(argsLike.model)).catch(() => null);
                      const okSub = resolvedSub && (!allowedModelIds.length || allowedModelIds.includes(resolvedSub.encodedId) || allowedModelIds.includes(resolvedSub.modelId));
                      if (okSub) {
                        subProvider = resolvedSub.provider;
                        subModel = resolvedSub.modelId;
                        usedModelNote = resolvedSub.encodedId;
                      }
                    } else if (!modelCanSeeImages(currentModel)) {
                      const looksVisual = /\.(png|jpe?g|webp|gif)\b/i.test(taskText) || /ảnh|hình ảnh|\bimage\b|\bvision\b|nhìn/i.test(taskText);
                      if (looksVisual && allowedModelIds.length) {
                        const providers = await providersSvc.getConfiguredProviders().catch(() => []);
                        const fb = providersSvc.selectAutoModel({ providers, allowed: new Set(allowedModelIds), needsVision: true, needsTools: true });
                        if (fb?.provider && fb?.modelId) {
                          subProvider = fb.provider;
                          subModel = fb.modelId;
                          usedModelNote = fb.encodedId;
                        }
                      }
                    }
                    return { subProvider, subModel, usedModelNote };
                  };
                  const runOneSubagent = async (subProfile, taskText, argsLike, agentName = "") => {
                    teamSpawned = true;
                    const { subProvider, subModel, usedModelNote } = await resolveSubAgentModel(argsLike, taskText);
                    /* Thành viên team: có tên riêng, nhận bảng việc + hộp
                       thư lúc bắt đầu và có công cụ team như lead. */
                    const childTeam = team ? { sessionId: team.sessionId, agentName: String(agentName || `${subProfile}-1`) } : null;
                    const boardText = childTeam
                      ? teamDb.formatTeamBoard(teamDb.teamSnapshot(childTeam.sessionId, childTeam.agentName), childTeam.agentName)
                      : "";
                    const subEmit = (ev) => {
                      try {
                        if (ev.type === "tool.update" && ev.part) emit({ ...ev, part: { ...ev.part, subagent: agentName || subProfile } });
                        else emit(ev);
                      } catch {}
                    };
                    let sub = null;
                    let subError = null;
                    try { sub = await runAgent({
                      provider: subProvider, apiKey, model: subModel, workspaceRoot, profile: subProfile, permissionMode,
                      messages: [
                        { role: "system", content: [buildCodingGuardrails(), buildWorkspaceContext(workspaceRoot), subInstructions[subProfile], "Bạn là subagent được mở để làm đúng nhiệm vụ con dưới đây. Kết quả cuối chỉ gồm phần tóm tắt dành cho lượt chính — viết gọn, nêu file/đã kiểm tra gì, không lời chào.", childTeam ? `Bạn là thành viên "${childTeam.agentName}" của agent team (lead nhận thư tại địa chỉ "lead"). Bảng việc chung và tin nhắn chưa đọc lúc bạn bắt đầu:\n${boardText}\nQuy tắc team: dùng team_task_list xem việc, team_task_claim nhận việc chưa bị chặn bởi phụ thuộc, team_send_message nhắn cho lead hoặc thành viên khác theo tên (hoặc "everyone"), team_task_update báo hoàn thành kèm kết quả. Đừng sửa file thuộc nhiệm vụ của thành viên khác.` : ""].filter(Boolean).join("\n\n") },
                        { role: "user", content: String(taskText || "") },
                      ],
                      emit: subEmit, signal, userId, depth: depth + 1, goal: null, team: childTeam, visionFallback, allowedModelIds,
                    }); } catch (e) { subError = e; }
                    if (childTeam) {
                      /* Thông báo idle tự động cho lead (kèm đáp án cuối)
                         như mô hình Agent Teams: lead không phải chờ hỏi. */
                      try {
                        let released = [];
                        try { released = teamDb.releaseTeamTasks(childTeam.sessionId, childTeam.agentName); } catch {}
                        const releaseNote = released.length ? ` Chưa chốt nhiệm vụ ${released.map((n) => `#${n}`).join(", ")} — đã trả về pending để giao lại.` : "";
                        const errorNote = subError ? ` Lượt gặp lỗi: ${String(subError.message || subError).slice(0, 200)}.` : "";
                        teamDb.postTeamMessage(childTeam.sessionId, childTeam.agentName, "lead", `[idle] ${childTeam.agentName} đã xong lượt.${releaseNote}${errorNote} ${String(sub?.finalText || "").slice(0, 1200)}`);
                        emit({ type: "team.update", snapshot: teamDb.teamSnapshot(childTeam.sessionId, team.agentName) });
                      } catch {}
                    }
                    if (subError) throw subError;
                    return { finalText: sub.finalText, usedModelNote };
                  };
                  const rawTasks = Array.isArray(args?.tasks) && args.tasks.length ? args.tasks : null;
                  if (rawTasks) {
                    const results = new Array(rawTasks.length).fill("");
                    let nextTaskIdx = 0;
                    const worker = async () => {
                      while (true) {
                        const idx = nextTaskIdx++;
                        if (idx >= rawTasks.length) break;
                        const el = rawTasks[idx] || {};
                        const rawProfile = String(el?.profile || "explore");
                        const taskText = String(el?.task || "");
                        try {
                          const permOne = evaluatePermission("subagent", { profile: rawProfile, task: taskText }, { profile, mode: permissionMode, workspaceRoot });
                          if (permOne.effect === "deny") {
                            results[idx] = `Subagent ${idx} lỗi: ${permOne.reason || "không được phép"}`;
                            continue;
                          }
                          const subProfile = ["build", "plan", "explore"].includes(rawProfile) ? rawProfile : "explore";
                          const agentName = String(el?.name || "").trim() || `${subProfile}-${idx + 1}`;
                          const one = await runOneSubagent(subProfile, taskText, el, agentName);
                          results[idx] = `Kết quả từ thành viên ${agentName} (${subProfile}${one.usedModelNote ? ", model " + one.usedModelNote : ""}):\n${one.finalText}`;
                        } catch (e) {
                          results[idx] = `Subagent ${idx} lỗi: ${e.message}`;
                        }
                      }
                    };
                    await Promise.all(Array.from({ length: Math.min(MAX_CONCURRENT_SUBAGENTS, rawTasks.length) }, () => worker()));
                    resultText = results.join("\n\n");
                    if (team) {
                      try { resultText += `\n\nBảng nhóm hiện tại:\n${teamDb.formatTeamBoard(teamDb.teamSnapshot(team.sessionId, team.agentName), team.agentName)}`; } catch {}
                    }
                  } else {
                    const subProfile = ["build", "plan", "explore"].includes(args?.profile) ? args.profile : "explore";
                    const agentName = String(args?.name || "").trim() || subProfile;
                    const one = await runOneSubagent(subProfile, String(args?.task || ""), args, agentName);
                    resultText = `Kết quả từ thành viên ${agentName} (${subProfile}${one.usedModelNote ? ", model " + one.usedModelNote : ""}):\n${one.finalText}`;
                    if (team) {
                      try { resultText += `\n\nBảng nhóm hiện tại:\n${teamDb.formatTeamBoard(teamDb.teamSnapshot(team.sessionId, team.agentName), team.agentName)}`; } catch {}
                    }
                  }
                }
              }
              else if (toolName === "websearch") resultText = JSON.stringify(await searchWeb(String(args.query || "")));
              else if (toolName === "webfetch") resultText = JSON.stringify(await fetchWebPage(String(args.url || ""), { format: args.format, timeout: args.timeout }));
              else if (toolName === "edit" || toolName === "write") resultText = toolsMod.executeEdit(preview);
              else if (toolName === "patch") resultText = toolsMod.executePatch(preview);
              else if (toolName === "shell") {
                if (args?.background === true || args?.background === "true") {
                  const job = backgroundJobs.startJob({
                    userId, workspaceRoot,
                    command: args.command, args: args.args, workdir: args.workdir, timeout: args.timeout, pty: args.pty,
                  });
                  toolJobId = job.id;
                  resultText = `Lệnh đang chạy nền. jobId: ${job.id}. Dùng shell_status để xem output, shell_kill để dừng nếu cần.`;
                } else {
                  resultText = await toolsMod.runCommand(workspaceRoot, args);
                  emitPreviewFromText(resultText, summarizeArgs(toolName, args));
                }
              }
              else resultText = await toolsMod.executeReadTool(toolName, args, workspaceRoot, {
                // Tới được đây nghĩa là đã được phép chạy (allow luôn hoặc ask vừa duyệt):
                // cho đọc đường dẫn ngoài workspace đã xét ở bước quyền.
                allowExternal: isPathOutsideWorkspace(args?.path || ".", workspaceRoot),
              });
            } catch (e) {
              resultText = `Lỗi: ${e.message}`;
              status = "error";
            }
          }
          if (undoFiles && status !== "error") {
            try { emit({ type: "undo.snapshot", files: undoFiles }); } catch {}
          }
        }
      }

      {
        const postHook = await runPostToolHooks({ toolName, args, resultText, status, profile, permissionMode, workspaceRoot });
        if (typeof postHook?.resultText === "string") resultText = postHook.resultText;
        if (typeof postHook?.status === "string") status = postHook.status;
      }

      // Ảnh đọc bằng công cụ read: đưa thành phần hình cho model thị giác ở lượt kế tiếp
      let imagePart = null;
      if (typeof resultText === "string" && resultText.startsWith("__CODING_IMAGE__:")) {
        const m = resultText.match(/^__CODING_IMAGE__:([^:]+):([\s\S]+)$/);
        if (m && !modelCanSeeImages(currentModel) && visionFallback?.provider && visionFallback?.modelId) {
          currentProvider = visionFallback.provider;
          currentModel = visionFallback.modelId;
        }
        if (m && modelCanSeeImages(currentModel)) {
          imagePart = { mime: m[1], b64: m[2], path: String(args.path || "") };
          resultText = `Đã đọc ảnh ${args.path} — ảnh đính kèm ngay sau kết quả này để bạn quan sát.`;
        } else {
          resultText = `File ảnh ${args.path} tồn tại nhưng model hiện tại (${currentModel}) không đọc được ảnh trực tiếp. Hãy nói rõ giới hạn này với người dùng thay vì đoán nội dung ảnh.`;
        }
      }
      return { tc, partBase, resultText, status, diff, toolJobId, imagePart };
    };
    const commitToolOutcome = (o) => {
      messages.push({ role: "tool", tool_call_id: o.tc.id, content: o.resultText.slice(0, 12000) });
      if (o.imagePart) {
        messages.push({
          role: "user",
          content: [
            { type: "text", text: `Ảnh trong file ${o.imagePart.path} (hãy quan sát và dùng cho nhiệm vụ):` },
            { type: "image_url", image_url: { url: `data:${o.imagePart.mime};base64,${o.imagePart.b64}` } },
          ],
        });
      }
      emit({
        type: "tool.update",
        part: { ...o.partBase, status: o.status, output: o.resultText.slice(0, 8000), ...(o.diff ? { diff: o.diff } : {}), ...(o.toolJobId ? { jobId: o.toolJobId } : {}) },
      });
    };
    const isParallelReadCall = (tc) => {
      const name = tc.function?.name || "";
      if (!isReadOnlyTool(name)) return false;
      try {
        const a = parseToolArgs(tc);
        const perm = mcpClient.isMcpTool(name)
          ? mcpClient.permissionFor(name, permissionMode)
          : evaluatePermission(name, a, { profile, mode: permissionMode, workspaceRoot });
        return perm?.effect === "allow";
      } catch { return false; }
    };
    let callIndex = 0;
    while (callIndex < toolCalls.length) {
      if (isParallelReadCall(toolCalls[callIndex])) {
        const run = [];
        while (callIndex < toolCalls.length && isParallelReadCall(toolCalls[callIndex])) run.push(toolCalls[callIndex++]);
        const outcomes = await Promise.all(run.map((tc) => executeOneToolCall(tc)));
        for (const o of outcomes) commitToolOutcome(o);
      } else {
        commitToolOutcome(await executeOneToolCall(toolCalls[callIndex++]));
      }
    }
  }

  if (finalText === null) {
    // Hết lượt: ép trả lời bằng một lượt gọi thường dựa trên toàn bộ ngữ cảnh đã có
    const finalMessages = [...messages, {
      role: "system",
      content: "Hãy trả lời câu hỏi của người dùng ngay bây giờ dựa trên toàn bộ ngữ cảnh và kết quả công cụ đã có. Không gọi thêm công cụ, không xuất bất kỳ cú pháp tool_call nào.",
    }];
    const res = await callChatNonStream({
      provider: currentProvider, apiKey, model: currentModel, messages: trimHistoryForModel(finalMessages),
      maxTokens: 8192, temperature: 0.3, signal,
    });
    if (!res.ok) {
      const err = new Error("upstream"); err.status = res.status; err.body = res.text; throw err;
    }
    finalText = stripToolMarkup(res.json?.choices?.[0]?.message?.content || "");
  }
  if (goal && !goalAchieved) {
    try {
      emit({
        type: "goal.review", goal: goalText, verdict: "not_yet",
        reason: goalStopReason || "Chưa xác nhận đạt trong số lượt cho phép; mục tiêu vẫn giữ cho các lượt sau.",
        attempt: goalAttempt, maxAttempts: goalMaxAttempts, maxMinutes: goalMaxMinutes,
        deadlineAt: goalDeadlineAt, progress: lastGoalReview?.progress ?? 0,
        criteria: lastGoalReview?.criteria || goalCriteriaTexts.map((text) => ({ text, done: false, evidence: "" })),
        completedAt: null,
      });
    } catch {}
  }
  if (!finalText.trim())
    finalText = "Mình chưa hoàn thành được nhiệm vụ này trong số lượt cho phép. Bạn hãy mô tả lại ngắn gọn hơn hoặc chia nhỏ nhiệm vụ rồi thử lại nhé.";
  return { finalText };
}


export { runAgent, resolveApproval, resolveQuestion, buildWorkspaceContext, toolsForProfile, modelCanSeeImages, estimateContextTokens, findPreviewUrls };
