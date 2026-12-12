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
import { toolsForProfile, isReadOnlyTool } from "./tool-registry.js";
import * as providersSvc from "../services/providers.js";
import { spawn as spawnChild } from "node:child_process";
import readlineMod from "node:readline";
const EXECUTE_RUNNER_PATH = path.join(__dirname, "..", "services", "execute-runner.js");

const MAX_MODEL_ROUNDS = 20;
const MAX_GOAL_ATTEMPTS = 3;

async function reviewGoal({ provider, apiKey, model, goal, finalText, signal }) {
  try {
    const res = await callChatNonStream({
      provider, apiKey, model, temperature: 0,
      messages: [
        { role: "system", content: "Bạn là người rà soát độc lập. Chỉ trả về JSON đúng dạng {achieved: true hoặc false, reason: lý do ngắn bằng tiếng Việt}. achieved=true chỉ khi báo cáo dưới đây chứng minh MỌI phần của mục tiêu đã đạt; còn nghi ngờ thì false." },
        { role: "user", content: `Mục tiêu:\n${goal}\n\nBáo cáo kết quả của lượt làm:\n${String(finalText || "").slice(0, 6000)}` },
      ],
      maxTokens: 400, signal,
    });
    if (!res.ok) return { achieved: false, reason: "Không gọi được lượt rà soát lúc này." };
    const txt = String(res.json?.choices?.[0]?.message?.content || "");
    const m = txt.match(/\{[\s\S]*\}/);
    if (m) {
      const j = JSON.parse(m[0]);
      return { achieved: j.achieved === true, reason: String(j.reason || "").slice(0, 500) };
    }
    return { achieved: false, reason: txt.slice(0, 300) };
  } catch {
    return { achieved: false, reason: "Lượt rà soát bị gián đoạn." };
  }
}
const MAX_TOOL_ROUNDS = 3;
const pendingApprovals = new Map();
const pendingQuestions = new Map();

function resolveQuestion(id, answer) {
  const entry = pendingQuestions.get(id);
  if (!entry) return false;
  pendingQuestions.delete(id);
  entry.resolve(typeof answer === "string" && answer.trim() ? answer.slice(0, 4000) : null);
  return true;
}
function waitQuestion(id, signal, timeoutMs = 10 * 60 * 1000) {
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve(null);
    const onAbort = () => { if (pendingQuestions.delete(id)) resolve(null); };
    pendingQuestions.set(id, { resolve });
    signal?.addEventListener("abort", onAbort, { once: true });
    setTimeout(() => {
      if (pendingQuestions.delete(id)) {
        signal?.removeEventListener("abort", onAbort);
        resolve(null);
      }
    }, timeoutMs);
  });
}

/* Model được coi là đọc được ảnh: các model thị giác đã kiểm chứng + họ tên có dấu hiệu vl/vision. */
const VISION_MODEL_HINTS = ["minimax-m3", "nemotron-3.5-super-vl", "inkling-2", "-vl-", "vision"];
function modelCanSeeImages(model) {
  const m = String(model || "").toLowerCase();
  return VISION_MODEL_HINTS.some((h) => m.includes(h));
}

function resolveApproval(id, approved) {
  const entry = pendingApprovals.get(id);
  if (!entry) return false;
  pendingApprovals.delete(id);
  entry.resolve(!!approved);
  return true;
}
function waitApproval(id, signal, timeoutMs = 5 * 60 * 1000) {
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve(false);
    const onAbort = () => {
      if (pendingApprovals.delete(id)) resolve(false);
    };
    pendingApprovals.set(id, { resolve });
    signal?.addEventListener("abort", onAbort, { once: true });
    setTimeout(() => {
      if (pendingApprovals.delete(id)) {
        signal?.removeEventListener("abort", onAbort);
        resolve(false);
      }
    }, timeoutMs);
  });
}

/* Định nghĩa toàn bộ công cụ nằm trong tool-registry.js (một chỗ khai báo). */


function buildWorkspaceContext(rootReal) {
  const lines = [`Workspace: ${rootReal}`];
  // Cây thư mục 2 cấp đầu (bỏ thư mục nặng)
  const SKIP = new Set(["node_modules", ".git", "data", "dist", "build", ".next"]);
  const tree = [];
  const walk = (dir, relPrefix, depth) => {
    if (depth > 2 || tree.length >= 200) return;
    let entries = [];
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    entries.sort((a, b) => (a.isDirectory() === b.isDirectory() ? a.name.localeCompare(b.name) : a.isDirectory() ? -1 : 1));
    for (const e of entries) {
      if (SKIP.has(e.name)) continue;
      const rel = relPrefix ? `${relPrefix}/${e.name}` : e.name;
      tree.push(e.isDirectory() ? `${rel}/` : rel);
      if (tree.length >= 200) return;
      if (e.isDirectory()) walk(path.join(dir, e.name), rel, depth + 1);
    }
  };
  walk(rootReal, "", 0);
  if (tree.length) lines.push("\nCấu trúc workspace (2 cấp đầu):\n" + tree.join("\n"));
  // AGENTS.md của dự án đích
  try {
    const agentsPath = path.join(rootReal, "AGENTS.md");
    if (fs.existsSync(agentsPath)) {
      const txt = fs.readFileSync(agentsPath, "utf8").slice(0, 4000);
      if (txt.trim()) lines.push(`\nHướng dẫn dự án trong AGENTS.md của workspace:\n${txt}`);
    }
  } catch {}
  // Scripts có sẵn trong package.json
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(rootReal, "package.json"), "utf8"));
    const scripts = Object.keys(pkg.scripts || {});
    if (scripts.length) lines.push(`\nScripts npm có sẵn: ${scripts.join(", ")}`);
  } catch {}
  try {
    const skills = skillsMod.advertisedSkills(skillsMod.discoverSkills(rootReal));
    if (skills.length)
      lines.push("\nSkills sẵn có (dùng công cụ skill với id tương ứng để nạp hướng dẫn khi phù hợp):\n" +
        skills.map((s) => `- ${s.id}${s.name && s.name !== s.id ? ` (${s.name})` : ""}: ${s.description}`).join("\n"));
  } catch {}
  return lines.join("\n");
}

/* Cắt gọn kết quả công cụ cũ khi ngữ cảnh phình to: giữ nguyên 4 kết quả gần nhất,
   các kết quả cũ hơn cắt còn 600 ký tự đầu. */
function trimHistoryForModel(messages) {
  const toolIdx = messages.map((m, i) => (m.role === "tool" ? i : -1)).filter((i) => i >= 0);
  const keepFrom = toolIdx.length > 4 ? toolIdx[toolIdx.length - 4] : Infinity;
  return messages.map((m, i) =>
    m.role === "tool" && i < keepFrom ? { ...m, content: String(m.content).slice(0, 600) } : m);
}

function summarizeArgs(toolName, args) {
  if (mcpClient.isMcpTool(toolName)) {
    try { return JSON.stringify(args || {}).slice(0, 200); } catch { return toolName; }
  }
  if (toolName === "patch") {
    const n = (String(args?.patch || "").match(/\*\*\* (?:Add|Update|Delete) File:/g) || []).length;
    return `${n} file`;
  }
  if (toolName === "question") return String(args?.question || "").slice(0, 200);
  if (toolName === "execute") return String(args?.code || "").split("\n")[0].slice(0, 120);
  if (toolName === "browser_open") return String(args?.url || "") + (args?.engine && args.engine !== "auto" ? ` [engine: ${args.engine}]` : "");
  if (toolName === "browser_act") return `${args?.action || ""} ${args?.ref || ""}`.trim();
  if (toolName === "browser_snapshot" || toolName === "browser_screenshot" || toolName === "browser_close") return String(args?.pageId || "*");
  if (toolName === "subagent") return `${args?.profile || ""}: ${String(args?.task || "").slice(0, 120)}`;
  if (toolName === "skill") return String(args?.id || "");
  if (toolName === "shell_status" || toolName === "shell_kill" || toolName === "shell_write") return String(args?.jobId || "");
  if (toolName === "shell")
    return [args?.command, ...(Array.isArray(args?.args) ? args.args : [])].filter(Boolean).join(" ");
  return String(args?.path || args?.query || args?.url || args?.pattern || "").slice(0, 200);
}

/**
 * Chạy một lượt nhiệm vụ của agent cho tới câu trả lời cuối.
 * emit(event): phát sự kiện ra SSE/DB phía máy chủ (tool.update, approval.request, ...).
 */

/* Cầu nối cho execute: áp cổng quyền cho từng lời gọi tools.* từ đoạn code của model. */
async function executeBridgeCall(name, args, ctx) {
  const { emit, signal, profile, permissionMode, workspaceRoot, undoSink } = ctx;
  let preview = null;
  let diff = null;
  try {
    if (name === "edit" || name === "write") { preview = toolsMod.previewEdit(workspaceRoot, name, args); diff = preview.diff; }
    else if (name === "patch") { preview = toolsMod.previewPatch(workspaceRoot, String(args.patch || "")); diff = preview.diff; }
  } catch (e) { return `Lỗi: ${e.message}`; }
  const perm = evaluatePermission(name, args, { profile, mode: permissionMode, workspaceRoot });
  if (perm.effect === "deny") return `Bị chặn bởi quyền: ${perm.reason || "không được phép"}`;
  if (perm.effect === "ask") {
    const approvalId = crypto.randomUUID();
    emit({
      type: "approval.request", approvalId, toolName: `execute→${name}`,
      argsSummary: summarizeArgs(name, args), diff: diff || undefined,
      command: name === "shell" ? summarizeArgs(name, args) : undefined,
      reason: perm.reason || "",
    });
    const approved = await waitApproval(approvalId, signal);
    emit({ type: "approval.resolved", approvalId, decision: approved ? "allow" : "deny" });
    if (!approved) return "Người dùng đã từ chối thực thi này trong đoạn code.";
  }
  try {
    if (name === "edit" || name === "write") {
      const before = fs.existsSync(preview.absPath) ? fs.readFileSync(preview.absPath, "utf8") : null;
      const text = toolsMod.executeEdit(preview);
      if (undoSink) undoSink.push({ path: preview.rel, before, after: preview.newContent });
      return text;
    }
    if (name === "patch") {
      const text = toolsMod.executePatch(preview);
      if (undoSink) for (const f of preview.files) undoSink.push({ path: f.rel, before: f.before, after: f.after });
      return text;
    }
    if (name === "websearch") return JSON.stringify(await searchWeb(String(args.query || "")));
    if (name === "webfetch") return JSON.stringify(await fetchWebPage(String(args.url || ""), { format: args.format, timeout: args.timeout }));
    if (name === "shell") return await toolsMod.runCommand(workspaceRoot, args);
    return await toolsMod.executeReadTool(name, args, workspaceRoot, {
      allowExternal: isPathOutsideWorkspace(args?.path || ".", workspaceRoot),
    });
  } catch (e) {
    return `Lỗi: ${e.message}`;
  }
}

function runExecuteCode({ code, timeout, emit, signal, profile, permissionMode, workspaceRoot, undoSink }) {
  const timeoutMs = Math.min(300000, Math.max(1000, Math.floor(Number(timeout) || 120000)));
  return new Promise((resolve) => {
    const child = spawnChild(process.execPath, ["--max-old-space-size=128", EXECUTE_RUNNER_PATH], {
      env: { PATH: process.env.PATH || "", NODE_NO_WARNINGS: "1" },
      stdio: ["pipe", "pipe", "pipe"],
    });
    let settled = false;
    const finish = (text, isError) => {
      if (settled) return;
      settled = true;
      try { child.kill("SIGKILL"); } catch {}
      resolve({ text, isError: !!isError });
    };
    const timer = setTimeout(() => finish("Đoạn code chạy quá thời gian cho phép và đã bị dừng.", true), timeoutMs);
    timer.unref?.();
    const done = (v, isError) => { clearTimeout(timer); finish(v, isError); };
    child.on("error", (e) => done(`Lỗi khởi chạy execute: ${e.message}`, true));
    child.on("exit", (c) => { if (!settled) done(`Tiến trình execute kết thúc sớm (mã ${c}).`, true); });
    const rl = readlineMod.createInterface({ input: child.stdout, terminal: false });
    rl.on("line", async (line) => {
      let msg;
      try { msg = JSON.parse(line); } catch { return; }
      if (msg.type === "call") {
        const text = await executeBridgeCall(String(msg.name || ""), msg.args || {}, { emit, signal, profile, permissionMode, workspaceRoot, undoSink }).catch((e) => `Lỗi: ${e.message}`);
        try { child.stdin.write(JSON.stringify({ type: "result", id: msg.id, text }) + "\n"); } catch {}
      } else if (msg.type === "done") {
        const logs = Array.isArray(msg.logs) && msg.logs.length ? `\nconsole.log:\n${msg.logs.join("\n")}` : "";
        done(`Kết quả: ${msg.result === null || msg.result === undefined ? "(không có giá trị trả về)" : msg.result}${logs}`.slice(0, 16000), false);
      } else if (msg.type === "error") {
        const logs = Array.isArray(msg.logs) && msg.logs.length ? `\nconsole.log:\n${msg.logs.join("\n")}` : "";
        done(`Đoạn code báo lỗi: ${msg.message}${logs}`.slice(0, 16000), true);
      }
    });
    child.stdin.write(JSON.stringify({ type: "init", code: String(code || "") }) + "\n");
    if (signal) {
      const onAbort = () => done("Đã dừng theo yêu cầu của người dùng.", true);
      if (signal.aborted) onAbort();
      else signal.addEventListener("abort", onAbort, { once: true });
    }
  });
}

function describeToolCall(toolName, args) {
  const pathOf = () => String(args?.path || "").slice(0, 80);
  switch (toolName) {
    case "read": return `đọc ${pathOf() || "file"}`;
    case "glob": return `tìm file theo mẫu ${String(args?.pattern || "").slice(0, 60)}`;
    case "grep": return `tìm "${String(args?.pattern || "").slice(0, 40)}" trong mã nguồn`;
    case "edit": return `sửa ${pathOf()}`;
    case "write": return `ghi file ${pathOf()}`;
    case "patch": return "áp bản vá nhiều file";
    case "shell": return `chạy lệnh ${summarizeArgs(toolName, args)}`;
    case "websearch": return `tìm kiếm trên web: ${String(args?.query || "").slice(0, 60)}`;
    case "webfetch": return `mở trang ${String(args?.url || "").slice(0, 80)}`;
    case "question": return "hỏi bạn một câu";
    case "skill": return `nạp kỹ năng ${String(args?.id || "")}`;
    case "subagent": return `giao việc con cho subagent (${args?.profile || "explore"})`;
    case "execute": return "chạy đoạn code điều phối công cụ";
    case "browser_open": return `mở trang bằng trình duyệt: ${String(args?.url || "").slice(0, 80)}`;
    case "browser_act": return `thao tác trên trang (${args?.action || ""})`;
    case "browser_snapshot": return "chụp lại cấu trúc trang";
    case "browser_screenshot": return "chụp ảnh màn hình trang";
    case "browser_close": return "đóng trang trình duyệt";
    case "worktree_create": return `tạo worktree ${args?.name || ""}`;
    case "worktree_list": return "liệt kê worktree";
    case "worktree_remove": return `xoá worktree ${args?.name || ""}`;
    case "shell_status": return "xem tiến trình nền";
    case "shell_kill": return "dừng tiến trình nền";
    case "shell_write": return "gửi dữ liệu vào tiến trình nền";
    default: return toolName;
  }
}

/* Câu cập nhật dự phòng khi model không viết chữ kèm lời gọi công cụ: vòng
   lặp tự nói một câu ngắn dựa trên các công cụ sắp gọi để người dùng không
   phải nhìn màn hình im lặng (câu này chỉ hiển thị trực tiếp, không lưu
   vào lịch sử hội thoại). */
function narrationForToolCalls(toolCalls) {
  const phrases = [];
  for (const tc of toolCalls.slice(0, 3)) {
    const name = tc.function?.name || "";
    let args = {};
    try { args = parseToolArgs(tc); } catch {}
    phrases.push(describeToolCall(name, args));
  }
  return phrases.length ? `Tôi sẽ ${phrases.join(", ")}.` : "";
}

async function runAgent({ provider, apiKey, model, workspaceRoot, profile, permissionMode, systemPrompt, messages, emit, signal, userId = 0, depth = 0, goal = null, visionFallback = null, allowedModelIds = [] }) {
  // Cặp provider/model có thể thay đổi trong lượt (vd chuyển sang model thị
  // giác dự phòng khi đọc ảnh); mọi lượt gọi model đều dùng cặp hiện tại.
  let currentProvider = provider;
  let currentModel = model;
  const tools = [...toolsForProfile(profile, depth, browserSvc.browserAvailable())];
  try { tools.push(...await mcpClient.getToolDefinitions()); } catch {}
  let finalText = null;
  let goalAttempt = 0;
  let goalAchieved = false;
  // Công cụ được skill đã nạp cho phép dùng trực tiếp (allowed-tools): bỏ qua
  // bước hỏi duyệt trong lượt chạy này đối với đúng các công cụ đó.
  const preApprovedTools = new Set();
  let toolsDisabled = false;
  let doomKey = null;
  let doomCount = 0;
  let emptyRetries = 0;
  let overflowCompacted = false;

  const callModel = (withTools, msgs) => callChatNonStream({
    provider: currentProvider, apiKey, model: currentModel, messages: msgs,
    tools: withTools ? tools : undefined,
    toolChoice: "auto",
    maxTokens: 8192, temperature: 0.3, signal,
  });

  for (let round = 0; round < MAX_MODEL_ROUNDS && finalText === null; round++) {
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
      if (goal && goalAttempt < MAX_GOAL_ATTEMPTS) {
        goalAttempt++;
        const review = await reviewGoal({ provider: currentProvider, apiKey, model: currentModel, goal, finalText, signal });
        goalAchieved = review.achieved;
        emit({ type: "goal.review", goal, verdict: review.achieved ? "achieved" : "not_yet", reason: review.reason, attempt: goalAttempt });
        if (review.achieved) {
          finalText += `\n\n(Mục tiêu đã được xác nhận đạt.)`;
          break;
        }
        if (goalAttempt >= MAX_GOAL_ATTEMPTS) break;
        messages.push({ role: "user", content: `Mục tiêu vẫn chưa đạt. Phần còn thiếu theo lượt rà soát: ${review.reason || "chưa rõ"}. Hãy tiếp tục làm phần còn thiếu ngay bây giờ (đừng lặp lại phần đã đạt), rồi kết thúc bằng báo cáo ngắn gọn gồm những gì đã bổ sung và kết quả kiểm tra.` });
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

      if (previewError) {
        resultText = `Lỗi: ${previewError}`;
        status = "error";
      } else {
        let perm = mcpClient.isMcpTool(toolName)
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
                const r = await runExecuteCode({ code: String(args.code || ""), timeout: args.timeout, emit, signal, profile, permissionMode, workspaceRoot, undoSink: sink });
                resultText = r.text;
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
              }
              else if (toolName === "shell_write") {
                const job = backgroundJobs.writeJobInput(String(args.jobId || ""), userId, String(args.input ?? ""));
                resultText = job ? `Đã gửi dữ liệu vào job ${job.id}. Trạng thái: ${job.status}` : `Không tìm thấy job nền: ${args.jobId}`;
              }
              else if (toolName === "shell_kill") {
                const job = backgroundJobs.killJob(String(args.jobId || ""), userId);
                resultText = job ? `Đã gửi lệnh dừng. Trạng thái job: ${job.status}` : `Không tìm thấy job nền: ${args.jobId}`;
              }
              else if (toolName === "subagent") {
                if (depth > 0) {
                  resultText = "Subagent không mở thêm subagent (độ sâu tối đa là 1).";
                  status = "error";
                } else {
                  const subProfile = ["build", "plan", "explore"].includes(args?.profile) ? args.profile : "explore";
                  const subInstructions = {
                    build: "Build mode: you may edit files and run check commands within the permission granted for each operation.",
                    plan: "Plan mode: analyze and propose a plan only; do not edit files or run state-changing commands.",
                    explore: "Explore mode: search and read only, to answer questions about the codebase; do not edit files or run commands.",
                  };
                  const subEmit = (ev) => {
                    try {
                      if (ev.type === "tool.update" && ev.part) emit({ ...ev, part: { ...ev.part, subagent: subProfile } });
                      else emit(ev);
                    } catch {}
                  };
                  // AI tự chọn model cho việc con khi cần năng lực khác (vd model thị giác):
                  let subProvider = currentProvider;
                  let subModel = currentModel;
                  let usedModelNote = "";
                  if (args.model && String(args.model) !== "auto") {
                    const resolvedSub = await providersSvc.resolveProvider(String(args.model)).catch(() => null);
                    const okSub = resolvedSub && (!allowedModelIds.length || allowedModelIds.includes(resolvedSub.encodedId) || allowedModelIds.includes(resolvedSub.modelId));
                    if (okSub) {
                      subProvider = resolvedSub.provider;
                      subModel = resolvedSub.modelId;
                      usedModelNote = resolvedSub.encodedId;
                    }
                  } else if (!modelCanSeeImages(currentModel)) {
                    // Việc con mang tính hình ảnh mà model hiện tại không nhìn
                    // được: vòng lặp tự chọn model thị giác đã kiểm chứng cho
                    // subagent, người dùng không cần nói gì thêm.
                    const taskText = String(args?.task || "");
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
                  const sub = await runAgent({
                    provider: subProvider, apiKey, model: subModel, workspaceRoot, profile: subProfile, permissionMode,
                    messages: [
                      { role: "system", content: [buildCodingGuardrails(), buildWorkspaceContext(workspaceRoot), subInstructions[subProfile], "Bạn là subagent được mở để làm đúng nhiệm vụ con dưới đây. Kết quả cuối chỉ gồm phần tóm tắt dành cho lượt chính — viết gọn, nêu file/đã kiểm tra gì, không lời chào."].filter(Boolean).join("\n\n") },
                      { role: "user", content: String(args?.task || "") },
                    ],
                    emit: subEmit, signal, userId, depth: depth + 1, goal: null, visionFallback, allowedModelIds,
                  });
                  resultText = `Kết quả từ subagent (${subProfile}${usedModelNote ? ", model " + usedModelNote : ""}):\n${sub.finalText}`;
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
                } else resultText = await toolsMod.runCommand(workspaceRoot, args);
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
    try { emit({ type: "goal.review", goal, verdict: "not_yet", reason: "Chưa xác nhận đạt trong số lượt cho phép; mục tiêu vẫn giữ cho các lượt sau.", attempt: goalAttempt }); } catch {}
  }
  if (!finalText.trim())
    finalText = "Mình chưa hoàn thành được nhiệm vụ này trong số lượt cho phép. Bạn hãy mô tả lại ngắn gọn hơn hoặc chia nhỏ nhiệm vụ rồi thử lại nhé.";
  return { finalText };
}

export { runAgent, resolveApproval, resolveQuestion, buildWorkspaceContext, toolsForProfile, modelCanSeeImages };
