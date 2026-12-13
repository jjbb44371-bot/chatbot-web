"use strict";
/* Handler {domain}: tách nguyên văn từ src/server.js khi chuyển sang Nest.js.
   Chữ ký (req, res) giữ nguyên để lớp Nest (passthrough) gọi trực tiếp. */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.join(__dirname, "..", "..");
const PUBLIC_DIR = path.join(ROOT_DIR, "public");
import { buildBaseGuardrails, STYLE_KEYS, resolveStyle, screenCustomInstruction, DEEP_THINK_INSTRUCTION, TOOL_INSTRUCTION } from "../security/guardrails.js";
import { WEB_SEARCH_TOOL, WEB_FETCH_TOOL, searchWeb, fetchWebPage } from "../services/search.js";
import { processAttachments } from "../services/attachments.js";
import { evaluatePermission as evaluateCodingPermission } from "../../coding-agent/src/agent/permissions.js";
import * as codingTools from "../../coding-agent/src/agent/tools.js";
import * as backgroundJobs from "../../coding-agent/src/services/background-jobs.js";
import * as mcpClient from "../../coding-agent/src/services/mcp-client.js";
import * as providersSvc from "../../coding-agent/src/services/providers.js";
import * as codingSkills from "../../coding-agent/src/services/skills.js";
import { DB_PATH, stmtGetSession, stmtInsertAttachment, stmtTouchSession, stmtGetUserByName, stmtCreateUser, stmtGetUserById, stmtDeleteToken, getSettings, saveSettings, createSession, listSessions, getSession, addMessage, deleteSession, recentHistory, sanitizeClientHistory } from "../db.js";
import { validUsername, validPassword, hashPassword, verifyPassword, createAuthToken, getAuthUser, publicUser } from "../auth.js";
import { sendJson, cors, readBody, readJson, nowIso } from "../http-util.js";
import { modelAllowed, resolveAllowedModels, resolveModelForRequest, handleModels, handleProbeModels } from "../models-service.js";
import { parseTextToolCalls, stripToolMarkup } from "../chat-text-tools.js";
import { shellApprovals, resolveCodingWorkspace, discoverCodingCommands } from "../coding-commands.js";
import { handlePreviewProxy } from "../preview-proxy.js";
import * as codingDb from "../../coding-agent/src/db.js";
import * as codingMemory from "../../coding-agent/src/services/memory.js";
import { buildCodingGuardrails } from "../../coding-agent/src/security/guardrails.js";
import { runAgent, resolveApproval, resolveQuestion, buildWorkspaceContext } from "../../coding-agent/src/agent/loop.js";

export async function handleChatStream(req, res) {
  let body;
  try {
    const raw = await readBody(req);
    body = JSON.parse(raw.toString("utf8") || "{}");
  } catch (e) {
    return sendJson(res, e.code === "TOO_LARGE" ? 413 : 400, {
      detail: e.code === "TOO_LARGE" ? "Payload quá lớn (tối đa khoảng 30MB)" : "Dữ liệu gửi lên không hợp lệ",
    });
  }
  let message = String(body.message || "").trim();
  const hasAttach = Array.isArray(body.attachments) && body.attachments.length > 0;
  if (!message && !hasAttach) return sendJson(res, 400, { detail: "Thiếu nội dung tin nhắn (message)" });
  if (!message) message = "Hãy xem các file đính kèm và cho tôi biết nội dung của chúng.";

  const authUser = getAuthUser(req);
  let sessionId = String(body.sessionId || "");
  if (authUser) {
    const existing = sessionId ? stmtGetSession.get(sessionId) : null;
    if (!existing || existing.user_id !== authUser.id)
      sessionId = createSession(message.split("\n")[0], authUser.id).id;
  } else {
    sessionId = ""; // khách vãng lai: chat bình thường nhưng không lưu đoạn chat
  }
  const saved = getSettings(authUser ? authUser.id : null);
  const requestedModel = body.model || saved.model;
  if (!(await modelAllowed(requestedModel))) {
    return sendJson(res, 400, { code: "model_not_allowed", detail: "Model không nằm trong danh sách được hỗ trợ" });
  }
  const resolvedStyle = resolveStyle(body.style, saved);
  const temperature = resolvedStyle.temp;
  // Suy luận sâu: CHỈ dành cho tài khoản đã đăng nhập — khách gửi lên cũng bị máy chủ bỏ qua.
  const deepThink = !!authUser && body.deepThink === true;
  // Tìm kiếm web (agent loop): cũng chỉ dành cho tài khoản đã đăng nhập.
  const webSearchEnabled = !!authUser && body.webSearch === true;
  // Phân cấp prompt: quy tắc gốc (server) đứng đầu → phong cách → hướng dẫn
  // tùy chỉnh của người dùng ở cuối và không được ghi đè các lớp trên.
  let customInstruction = "";
  if (resolvedStyle.key === "custom") {
    customInstruction = String(body.customInstruction ?? saved.custom_instruction ?? "").slice(0, 1000);
    if (!screenCustomInstruction(customInstruction)) {
      return sendJson(res, 422, {
        code: "unsafe_custom_instruction",
        detail: "Hướng dẫn tùy chỉnh chứa nội dung không phù hợp",
      });
    }
  }
  // Đính kèm chỉ phụ thuộc body + authUser nên xử lý TRƯỚC khi phân giải nhà
  // cung cấp: nhu cầu thị giác/công cụ quyết định cách chọn model "auto".
  const attachments = processAttachments(body.attachments, !!authUser);
  const resolvedProvider = await resolveModelForRequest(requestedModel, {
    needsVision: attachments.images.length > 0,
    needsTools: webSearchEnabled,
  });
  if (!resolvedProvider) {
    return sendJson(res, 503, {
      code: "no_api_key",
      detail:
        "Máy chủ chưa cấu hình API key cho nhà cung cấp của model đã chọn. Quản trị viên hãy thêm khóa " +
        "tương ứng vào file .env cạnh server.js (ví dụ NVIDIA_API_KEY, OPENAI_API_KEY, ANTHROPIC_API_KEY...) " +
        "rồi khởi động lại node server.js.",
    });
  }
  const provider = resolvedProvider.provider;
  const model = resolvedProvider.modelId;
  const system = [
    buildBaseGuardrails(),
    String(resolvedStyle.prompt || "").trim(),
    customInstruction
      ? `Hướng dẫn tùy chỉnh của người dùng (chỉ bổ sung cho phong cách trả lời, đứng SAU và không được mâu thuẫn hay ghi đè các quy tắc ở trên):\n${customInstruction}`
      : "",
    deepThink ? DEEP_THINK_INSTRUCTION : "",
    webSearchEnabled ? TOOL_INSTRUCTION : "",
  ].filter(Boolean).join("\n\n");
  const storedText = message + (attachments.saved.length
    ? `\n[Đính kèm: ${attachments.saved.map((s) => s.filename).join(", ")}]` : "");
  let history, userMsg = null;
  if (authUser) {
    history = recentHistory(sessionId, 20).map((m) => ({ role: m.role, content: m.content }));
    userMsg = addMessage(sessionId, "user", storedText, message.split("\n")[0]);
    if (userMsg) {
      for (const s of attachments.saved)
        stmtInsertAttachment.run(userMsg.id, sessionId, s.filename, s.mime_type, s.size_bytes, s.stored_path, s.kind, nowIso());
    }
  } else {
    history = sanitizeClientHistory(body.history); // khách: ngữ cảnh từ bộ nhớ trình duyệt, không lưu DB
  }
  const fullText = message + attachments.docText;
  const userContent = attachments.images.length
    ? [{ type: "text", text: fullText }, ...attachments.images]
    : fullText;
  const messages = [
    ...(system ? [{ role: "system", content: system }] : []),
    ...history,
    { role: "user", content: userContent },
  ];

  /* Agent loop tìm kiếm web: model gọi công cụ -> máy chủ thực thi tìm kiếm ->
     đưa kết quả quay lại -> model trả lời. Tối đa 3 vòng gọi công cụ.
     Nếu model không hỗ trợ tools (lỗi 400 ở vòng đầu), tự động rơi xuống
     đường streaming thường bên dưới như chưa từng bật tìm kiếm. */
  let precomputedAnswer = null;
  if (webSearchEnabled) {
    /* Một số model (điển hình MiniMax) đôi khi xuất lệnh gọi công cụ dưới dạng
       văn bản <tool_call>/<invoke> thay vì tool_calls có cấu trúc — nhận diện cả hai dạng. */
    let rounds = 0;
    let toolsUnsupported = false;
    while (rounds < 3) {
      let j = null;
      try {
        const r = await providersSvc.callChatCompletion({
          provider, model, messages, temperature,
          maxTokens: deepThink ? 8192 : 4096,
          tools: [WEB_SEARCH_TOOL, WEB_FETCH_TOOL], toolChoice: "auto",
          extraBody: { top_p: 0.95, ...(deepThink ? { reasoning_effort: "high" } : {}) },
          timeoutMs: 120000,
        });
        if (!r.ok) {
          if (r.status === 400 && rounds === 0) { toolsUnsupported = true; break; } // không hỗ trợ tools -> streaming thường
          res.writeHead(r.status, { "Content-Type": "application/json; charset=utf-8" });
          return res.end(r.text || "");
        }
        j = r.json;
      } catch (e) {
        if (!res.writableEnded) sendJson(res, 502, { detail: `Không gọi được model: ${e.message}` });
        return;
      }
      const msg = j.choices?.[0]?.message;
      let toolCalls = msg?.tool_calls || [];
      if (!toolCalls.length && msg?.content) {
        const parsed = parseTextToolCalls(msg.content);
        if (parsed.length) toolCalls = parsed;
      }
      if (!toolCalls.length) { precomputedAnswer = stripToolMarkup(msg?.content || ""); break; }
      messages.push(msg?.tool_calls?.length ? msg : { role: "assistant", content: "", tool_calls: toolCalls });
      for (const tc of toolCalls) {
        let content;
        if (tc.function?.name === "web_search") {
          let q = "";
          try { q = JSON.parse(tc.function.arguments || "{}").query || ""; } catch {}
          content = JSON.stringify(q ? await searchWeb(q) : []);
        } else if (tc.function?.name === "web_fetch") {
          let url = "";
          try { url = JSON.parse(tc.function.arguments || "{}").url || ""; } catch {}
          content = JSON.stringify(url ? await fetchWebPage(url) : { error: "Thiếu url" });
        } else {
          content = JSON.stringify({ error: "Công cụ không tồn tại" });
        }
        messages.push({ role: "tool", tool_call_id: tc.id, content: content.slice(0, 12000) });
      }
      rounds++;
    }
    if (!toolsUnsupported && precomputedAnswer === null) {
      // Hết lượt tìm kiếm mà model vẫn muốn gọi thêm: ép trả lời bằng một lượt gọi thường
      // (không tools) dựa trên kết quả đã tìm được, rồi phát lại dạng SSE như bên dưới.
      try {
        const finalMessages = [...messages, { role: "system", content: "Hãy trả lời câu hỏi của người dùng ngay bây giờ dựa trên toàn bộ ngữ cảnh và kết quả tìm kiếm đã có. Không gọi thêm công cụ, không xuất bất kỳ cú pháp tool_call nào." }];
        const r = await providersSvc.callChatCompletion({
          provider, model, messages: finalMessages, temperature,
          maxTokens: deepThink ? 8192 : 4096,
          extraBody: { top_p: 0.95, ...(deepThink ? { reasoning_effort: "high" } : {}) },
          timeoutMs: 120000,
        });
        if (!r.ok) {
          res.writeHead(r.status, { "Content-Type": "application/json; charset=utf-8" });
          return res.end(r.text || "");
        }
        precomputedAnswer = stripToolMarkup(r.json?.choices?.[0]?.message?.content || "");
      } catch (e) {
        if (!res.writableEnded) sendJson(res, 502, { detail: `Không gọi được model: ${e.message}` });
        return;
      }
    }
    if (precomputedAnswer !== null && !precomputedAnswer.trim())
      precomputedAnswer = "Mình chưa lấy được thông tin mới nhất lúc này. Bạn thử hỏi lại sau ít phút nhé.";
  }
  if (precomputedAnswer !== null) {
    // Model đã trả lời xong sau khi có kết quả tìm kiếm: phát lại dạng SSE như streaming cho đồng nhất giao diện
    res.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    });
    for (const chunk of precomputedAnswer.match(/[\s\S]{1,40}/g) || [])
      res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: chunk } }] })}\n\n`);
    res.write("data: [DONE]\n\n");
    if (authUser && sessionId) {
      if (precomputedAnswer.trim()) addMessage(sessionId, "assistant", precomputedAnswer.trim());
      else stmtTouchSession.run(nowIso(), sessionId);
    }
    return res.end();
  }

  const abort = new AbortController();
  res.on("close", () => abort.abort());

  let full = "";
  let headersSent = false;
  const writeHeads = () => {
    if (headersSent) return;
    headersSent = true;
    res.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    });
  };
  try {
    const streamRes = await providersSvc.streamChatCompletion(provider, {
      model, messages, temperature, maxTokens: deepThink ? 8192 : 4096,
      extraBody: { top_p: 0.95, ...(deepThink ? { reasoning_effort: "high" } : {}) },
      signal: abort.signal, timeoutMs: 300000,
    }, (delta) => {
      writeHeads();
      const out = {};
      if (delta.content) { out.content = delta.content; full += delta.content; }
      if (delta.reasoning) out.reasoning_content = delta.reasoning;
      if (out.content || out.reasoning_content)
        res.write(`data: ${JSON.stringify({ choices: [{ delta: out }] })}\n\n`);
    });
    if (!streamRes.ok && !headersSent) {
      res.writeHead(streamRes.status, { "Content-Type": "application/json; charset=utf-8" });
      return res.end(streamRes.text || "");
    }
    writeHeads();
    res.write("data: [DONE]\n\n");
  } catch {
    // Client ngắt kết nối giữa chừng — vẫn lưu phần trả lời đã nhận được.
  } finally {
    if (authUser && sessionId) {
      if (full.trim()) addMessage(sessionId, "assistant", full.trim());
      else stmtTouchSession.run(nowIso(), sessionId);
    }
    res.end();
  }
}
