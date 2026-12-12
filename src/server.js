#!/usr/bin/env node
"use strict";
/**
 * Chatbot AI — Full-stack server bằng Node.js.
 * Dùng: node:http + node:sqlite (tích hợp) và dotenv (đọc cấu hình .env).
 * Cần Node >= 22. Cài dependencies lần đầu: npm install
 *
 * Kiến trúc:
 *     Trình duyệt (index.html/app.js) —— không chứa API key nào
 *         |
 *         |  HTTP + SSE streaming (mọi tin nhắn BẮT BUỘC đi qua đây)
 *         v
 *     server.js  (Node http server: API + phục vụ file tĩnh)
 *         |-- SQLite (chatbot.db, qua node:sqlite): sessions, messages, settings
 *         |-- dotenv: đọc NVIDIA_API_KEY từ file .env cạnh server.js
 *         |-- NVIDIA NIM API (https://integrate.api.nvidia.com/v1)
 *
 * API:
 *     GET    /api/health                 tình trạng server, có key phía server không
 *     GET    /api/settings               cài đặt đã lưu (model, style — không trả system prompt)
 *     PUT    /api/settings               lưu cài đặt
 *     GET    /api/models                 danh sách model ĐÃ kiểm tra chạy được (probe phía máy chủ, cache 24h trong DB)
 *     POST   /api/sessions               tạo đoạn chat mới
 *     GET    /api/sessions               liệt kê đoạn chat (mới nhất trước)
 *     GET    /api/sessions/<id>          chi tiết + toàn bộ tin nhắn
 *     DELETE /api/sessions/<id>          xoá đoạn chat
 *     POST   /api/chat/stream            gửi tin nhắn -> server gọi model bằng key
 *                                        trong .env, trả streaming, tự lưu cả 2 phía
 *
 * API key: CHỈ nằm phía máy chủ — biến môi trường NVIDIA_API_KEY,
 * nạp từ file .env bằng thư viện dotenv khi server khởi động.
 * Trình duyệt không gửi key, người dùng cuối không nhìn thấy key.
 *
 * Chạy:  node server.js [port]       (mặc định 8080, bind 127.0.0.1)
 */
import http from "node:http";
import { fileURLToPath } from "node:url";
const __dirname = path.dirname(fileURLToPath(import.meta.url));
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import zlib from "node:zlib";
import { buildBaseGuardrails, STYLE_KEYS, resolveStyle, screenCustomInstruction, DEEP_THINK_INSTRUCTION, TOOL_INSTRUCTION } from "./security/guardrails.js";
import { WEB_SEARCH_TOOL, WEB_FETCH_TOOL, searchWeb, fetchWebPage } from "./services/search.js";
import { processAttachments } from "./services/attachments.js";
import { evaluatePermission as evaluateCodingPermission } from "../coding-agent/src/agent/permissions.js";
import * as codingTools from "../coding-agent/src/agent/tools.js";
import * as backgroundJobs from "../coding-agent/src/services/background-jobs.js";
import * as mcpClient from "../coding-agent/src/services/mcp-client.js";
import * as providersSvc from "../coding-agent/src/services/providers.js";
import * as codingSkills from "../coding-agent/src/services/skills.js";
import { DB_PATH, stmtGetSession, stmtInsertAttachment, stmtTouchSession, stmtGetUserByName, stmtCreateUser, stmtGetUserById, stmtDeleteToken, getSettings, saveSettings, createSession, listSessions, getSession, addMessage, deleteSession, recentHistory, sanitizeClientHistory } from "./db.js";
import { validUsername, validPassword, hashPassword, verifyPassword, createAuthToken, getAuthUser, publicUser } from "./auth.js";
import { sendJson, cors, readBody, readJson, nowIso } from "./http-util.js";
import { modelAllowed, resolveAllowedModels, resolveModelForRequest, handleModels, handleProbeModels } from "./models-service.js";
import { parseTextToolCalls, stripToolMarkup } from "./chat-text-tools.js";
import { shellApprovals, resolveCodingWorkspace, discoverCodingCommands } from "./coding-commands.js";
import { handlePreviewProxy } from "./preview-proxy.js";
import { startScheduleTimer } from "./schedules.js";
/* Coding Agent: lõi nằm ở thư mục riêng coding-agent/ nhưng chạy CHUNG trong tiến trình này
   (một máy chủ duy nhất ở cổng 8080 phục vụ cả chatbot lẫn trang /code.html). */
import * as codingDb from "../coding-agent/src/db.js";
import * as codingMemory from "../coding-agent/src/services/memory.js";
import { buildCodingGuardrails } from "../coding-agent/src/security/guardrails.js";
import { runAgent, resolveApproval, resolveQuestion, buildWorkspaceContext } from "../coding-agent/src/agent/loop.js";


const ROOT_DIR = path.join(__dirname, "..");
const PUBLIC_DIR = path.join(ROOT_DIR, "public");

// Nạp cấu hình từ file .env cạnh server.js bằng thư viện dotenv.
// File .env chứa NVIDIA_API_KEY (bí mật phía máy chủ — trình duyệt không hề biết).
// dotenv không ghi đè biến môi trường đã được đặt từ bên ngoài.
import dotenv from "dotenv";
dotenv.config({ path: path.join(ROOT_DIR, ".env"), quiet: true });

const PORT = Number(process.argv[2] || process.env.PORT || 8080);
const HOST = process.env.HOST || "127.0.0.1";



/* ================= API chat stream (lưu DB + gọi NVIDIA) ================= */
async function handleChatStream(req, res) {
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

/* Không có endpoint proxy gọi thẳng: trình duyệt chỉ được nói chuyện
   với máy chủ qua /api/*, và chỉ máy chủ mới nói chuyện với NVIDIA. */

/* ================= File tĩnh ================= */
const MIME = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8",
  ".md": "text/plain; charset=utf-8", ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml", ".ico": "image/x-icon", ".png": "image/png",
};
const BLOCKED = new Set([".env", "server.js", "package.json", "chatbot.db", "chatbot.db-wal", "chatbot.db-shm"]);
function serveStatic(req, res, pathname) {
  const rel = pathname === "/" ? "index.html" : decodeURIComponent(pathname.slice(1));
  const filePath = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!filePath.startsWith(PUBLIC_DIR) || BLOCKED.has(path.basename(filePath)) || rel.startsWith("node_modules/") || rel.startsWith("uploads/")) {
    return sendJson(res, 404, { detail: "Not found" });
  }
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) return sendJson(res, 404, { detail: "Not found" });
    res.writeHead(200, {
      "Content-Type": MIME[path.extname(filePath)] || "application/octet-stream",
      "Content-Length": stat.size,
    });
    if (req.method === "HEAD") return res.end();
    fs.createReadStream(filePath).pipe(res);
  });
}

/* ================= Coding Agent (trang /code.html + API /api/coding/*) ================= */
const PROFILE_INSTRUCTIONS_CODING = {
  build: "Build mode: you may edit files and run check commands within the permission granted for each operation.",
  plan: "Plan mode: analyze and propose a plan only; do not edit files or run state-changing commands.",
  explore: "Explore mode: search and read only, to answer questions about the codebase; do not edit files or run commands.",
};


async function handleCodingChat(req, res) {
  const authUser = getAuthUser(req);
  if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
  let body;
  try {
    const raw = await readBody(req, 1024 * 1024);
    body = JSON.parse(raw.toString("utf8") || "{}");
  } catch (e) {
    return sendJson(res, e.code === "TOO_LARGE" ? 413 : 400, { detail: "Dữ liệu gửi lên không hợp lệ" });
  }
  const task = String(body.message || body.task || "").trim();
  if (!task) return sendJson(res, 400, { detail: "Thiếu nội dung nhiệm vụ" });

  const profile = ["build", "plan", "explore"].includes(body.profile) ? body.profile : "build";
  const mode = ["ask", "auto", "accept"].includes(body.permissionMode) ? body.permissionMode : "ask";
  const requestedModel = String(body.model || "auto");
  if (!(await modelAllowed(requestedModel)))
    return sendJson(res, 400, { code: "model_not_allowed", detail: "Model không nằm trong danh sách được hỗ trợ" });
  const resolvedProvider = await resolveModelForRequest(requestedModel, { needsVision: false, needsTools: true });
  if (!resolvedProvider)
    return sendJson(res, 503, { code: "no_api_key", detail: "Máy chủ chưa cấu hình API key cho nhà cung cấp của model đã chọn" });
  const provider = resolvedProvider.provider;
  const model = resolvedProvider.encodedId;
  // Dự phòng thị giác: model đã chọn không có meta vision (kể cả không có
  // meta) thì chọn thêm ứng viên vision từ cùng allowed/providers để vòng
  // lặp chuyển sang khi đọc ảnh.
  let visionFallback = null;
  {
    const meta = Array.isArray(provider.models) ? provider.models.find((m) => m?.id === resolvedProvider.modelId) : undefined;
    if (!meta?.vision) {
      const allowed = await resolveAllowedModels();
      const providers = await providersSvc.getConfiguredProviders();
      const fb = providersSvc.selectAutoModel({ providers, allowed, needsVision: true, needsTools: true });
      const fbMeta = fb && Array.isArray(fb.provider.models) ? fb.provider.models.find((m) => m?.id === fb.modelId) : undefined;
      if (fb && fbMeta?.vision && !(fb.provider?.providerId === provider.providerId && fb.modelId === resolvedProvider.modelId))
        visionFallback = { provider: fb.provider, modelId: fb.modelId };
    }
  }

  const allowedModelIds = [...(await resolveAllowedModels().catch(() => new Set()))];

  const wsInput = String(body.workspace || "workspace/sample-app");
  const wsCandidates = path.isAbsolute(wsInput) ? [wsInput]
    : [path.join(ROOT_DIR, "coding-agent", wsInput), path.join(ROOT_DIR, wsInput)];
  const wsAbs = wsCandidates.find((p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } }) || wsCandidates[0];
  let workspaceRoot;
  try {
    if (!fs.existsSync(wsAbs) || !fs.statSync(wsAbs).isDirectory()) throw new Error("not_dir");
    workspaceRoot = fs.realpathSync(wsAbs);
  } catch {
    return sendJson(res, 400, { code: "invalid_workspace", detail: "Thư mục workspace không tồn tại" });
  }

  let session = body.sessionId ? codingDb.getSessionOwned(String(body.sessionId), authUser.id) : null;
  if (!session)
    session = codingDb.createSession({
      userId: authUser.id, username: authUser.username, workspace: workspaceRoot,
      profile, mode, model, title: task.split("\n")[0],
    });
  else
    codingDb.updateSessionMeta(session.id, { workspace: workspaceRoot, profile, mode, model });
  codingDb.setSessionTitleIfEmpty(session.id, task.split("\n")[0]);

  const allCodingEvents = codingDb.listEvents(session.id);
  let ctxStart = 0, ctxSummary = null;
  allCodingEvents.forEach((e, i) => {
    if (e.kind === "context_marker" && e.payload?.kind === "clear") { ctxStart = i + 1; ctxSummary = null; }
    if (e.kind === "context_summary") { ctxStart = i + 1; ctxSummary = e.payload?.summary || null; }
  });
  let activeGoal = null;
  {
    let latestGoal = null;
    for (const e of allCodingEvents) if (e.kind === "goal_marker") latestGoal = e.payload || {};
    if (latestGoal && latestGoal.status === "active" && String(latestGoal.goal || "").trim()) activeGoal = String(latestGoal.goal);
    if (typeof body.goal === "string" && body.goal.trim()) {
      activeGoal = body.goal.trim().slice(0, 2000);
      codingDb.appendEvent(session.id, "goal_marker", { payload: { goal: activeGoal, status: "active" } });
    }
  }
  const historyTexts = [
    ...(ctxSummary ? [{ role: "user", content: `Tóm tắt ngữ cảnh trước đó:\n${ctxSummary}` }] : []),
    ...allCodingEvents.slice(ctxStart)
      .filter((e) => e.kind === "text" && (e.role === "user" || e.role === "assistant"))
      .slice(-20)
      .map((e) => ({ role: e.role, content: e.content })),
  ];

  codingDb.appendEvent(session.id, "text", { role: "user", content: task });

  // Đóng băng phần lõi system prompt theo phiên (kiểu Hermes): lần đầu thì
  // dựng từ guardrails + ngữ cảnh workspace và lưu lại; các lượt sau dùng
  // lại ảnh chụp đó để prompt ổn định. Chỉ thị profile (volatile) vẫn gắn
  // theo lượt hiện tại ở cuối.
  let frozenCore = session.system_prompt || "";
  if (!frozenCore) {
    frozenCore = [buildCodingGuardrails(), buildWorkspaceContext(workspaceRoot)].filter(Boolean).join("\n\n");
    codingDb.setSessionSystemPrompt(session.id, frozenCore);
  }
  let system = (frozenCore + "\n\n" + PROFILE_INSTRUCTIONS_CODING[profile]).trim();
  try {
    const mcpSkills = await mcpClient.listMcpSkills();
    if (mcpSkills.length) {
      system += "\n\nKỹ năng MCP sẵn có (nạp bằng công cụ skill với id dạng <server>:<skill>):\n" +
        mcpSkills.map((s) => `- ${s.id}: ${s.description || "(không có mô tả)"}`).join("\n");
    }
  } catch {}
  if (allowedModelIds.length) {
    const shownModels = allowedModelIds.slice(0, 25);
    system += "\n\nModel khả dụng để tự chọn cho subagent khi việc con cần model khác (truyền vào tham số model của công cụ subagent): " +
      shownModels.join(", ") + (allowedModelIds.length > shownModels.length ? ` và ${allowedModelIds.length - shownModels.length} model khác` : "");
  }
  // Bộ nhớ bền vững theo tài khoản: phần volatile theo lượt, gắn sau frozenCore
  // (không lưu vào frozenCore/system_prompt của phiên).
  try {
    const memorySnapshot = codingMemory.memorySnapshotText(authUser.id);
    if (memorySnapshot) system += "\n\n" + memorySnapshot;
  } catch {}

  res.writeHead(200, {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  });
  const abort = new AbortController();
  res.on("close", () => abort.abort());

  const emit = (event) => {
    try { res.write(`data: ${JSON.stringify(event)}\n\n`); } catch {}
    try {
      if (event.type === "text.delta" && event.persist && event.text)
        codingDb.appendEvent(session.id, "text", { role: "assistant", content: String(event.text).trim() });
      else if (event.type === "preview.available")
        codingDb.appendEvent(session.id, "preview", { payload: { port: event.port, url: event.url, command: event.command || "" } });
      else if (event.type === "tool.update" && event.part)
        codingDb.appendEvent(session.id, "tool", { payload: event.part });
      else if (event.type === "approval.request")
        codingDb.appendEvent(session.id, "approval", { payload: { ...event, status: "pending" } });
      else if (event.type === "approval.resolved")
        codingDb.appendEvent(session.id, "approval", { payload: { ...event, status: "resolved" } });
      else if (event.type === "question.resolved")
        codingDb.appendEvent(session.id, "question", { payload: { question: event.question || "", options: event.options || [], answer: event.answer || "" } });
      else if (event.type === "goal.review")
        codingDb.appendEvent(session.id, "goal_marker", { payload: { goal: event.goal || "", status: event.verdict === "achieved" ? "achieved" : "active", review: event.reason || "", verdict: event.verdict || "" } });
      else if (event.type === "undo.snapshot" && Array.isArray(event.files) && event.files.length)
        codingDb.appendEvent(session.id, "undo_snapshot", { payload: { files: event.files } });
    } catch {}
  };
  emit({ type: "session", sessionId: session.id });

  try {
    const resolvedMeta = Array.isArray(provider.models) ? provider.models.find((m) => m?.id === resolvedProvider.modelId) : undefined;
    const contextLimit = Number(resolvedMeta?.context) || 0;
    const { finalText } = await runAgent({
      provider, model: resolvedProvider.modelId, workspaceRoot, profile, permissionMode: mode,
      messages: [
        { role: "system", content: system },
        ...historyTexts,
        { role: "user", content: task },
      ],
      emit, signal: abort.signal, userId: authUser.id, goal: activeGoal, visionFallback, allowedModelIds, contextLimit,
    });
    for (const chunk of (finalText.match(/[\s\S]{1,40}/g) || []))
      emit({ type: "text.delta", text: chunk });
    if (finalText.trim())
      codingDb.appendEvent(session.id, "text", { role: "assistant", content: finalText });
    emit({ type: "done", sessionId: session.id });
  } catch (e) {
    if (e?.name !== "AbortError") {
      console.error("[coding-agent]", e.status || "", e.message || e);
      emit({ type: "error", message: "Đã xảy ra lỗi khi tạo phản hồi. Vui lòng thử lại sau ít phút." });
      emit({ type: "done", sessionId: session.id });
    }
  } finally {
    res.end();
  }
}

/* ================= Router ================= */
const server = http.createServer(async (req, res) => {
  cors(res);
  const { pathname } = new URL(req.url, "http://localhost");
  const route = pathname.replace(/\/$/, "") || "/";
  try {
    if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }

    if (req.method === "GET" && route === "/api/health") {
      return sendJson(res, 200, {
        ok: true,
        service: "chatbot-fullstack-node",
        runtime: "node " + process.version,
        database: "sqlite (node:sqlite)",
        hasServerKey: Boolean((process.env.NVIDIA_API_KEY || "").trim()),
        time: nowIso(),
      });
    }
    if (route === "/api/auth/register" && req.method === "POST") {
      const b = await readJson(req);
      const username = String(b.username || "").trim();
      const password = String(b.password || "");
      // Kiểm tra hợp lệ PHÍA MÁY CHỦ là nguồn sự thật — gọi API trực tiếp cũng không bỏ qua được
      if (!validUsername(username) || !validPassword(password, username))
        return sendJson(res, 400, { code: "invalid_input", detail: "Tên đăng nhập hoặc mật khẩu không hợp lệ" });
      if (stmtGetUserByName.get(username))
        return sendJson(res, 409, { code: "username_taken", detail: "Tên đăng nhập đã tồn tại" });
      const info = stmtCreateUser.run(username, hashPassword(password), nowIso());
      const user = stmtGetUserById.get(Number(info.lastInsertRowid));
      return sendJson(res, 201, { token: createAuthToken(user.id), user: publicUser(user) });
    }
    if (route === "/api/auth/login" && req.method === "POST") {
      const b = await readJson(req);
      const username = String(b.username || "").trim();
      const password = String(b.password || "");
      const fail = () => sendJson(res, 401, { code: "invalid_credentials", detail: "Tên đăng nhập hoặc mật khẩu không đúng" });
      if (!validUsername(username) || !validPassword(password, username)) return fail();
      const user = stmtGetUserByName.get(username);
      if (!user || !verifyPassword(password, user.password_hash)) return fail();
      return sendJson(res, 200, { token: createAuthToken(user.id), user: publicUser(user) });
    }
    if (route === "/api/auth/logout" && req.method === "POST") {
      const m = (req.headers.authorization || "").match(/^Bearer\s+(.+)$/i);
      if (m) stmtDeleteToken.run(m[1].trim());
      return sendJson(res, 200, { ok: true });
    }
    if (route === "/api/auth/me" && req.method === "GET") {
      const user = getAuthUser(req);
      if (!user) return sendJson(res, 401, { code: "auth_required", detail: "Chưa đăng nhập" });
      return sendJson(res, 200, { user });
    }
    if (route === "/api/settings" && req.method === "GET") {
      const authUser = getAuthUser(req);
      if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
      const s = getSettings(authUser.id);
      return sendJson(res, 200, {
        model: s.model,
        style: s.style,
        deepThink: s.deep_think === "1",
        webSearch: s.web_search !== "0",
        customInstruction: s.custom_instruction || "",
        hasServerKey: Boolean((process.env.NVIDIA_API_KEY || "").trim()),
      });
    }
    if (route === "/api/settings" && req.method === "PUT") {
      const authUser = getAuthUser(req);
      if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
      const b = await readJson(req);
      const customInstruction = b.customInstruction ?? b.custom_instruction;
      if (customInstruction !== undefined && !screenCustomInstruction(customInstruction)) {
        return sendJson(res, 422, {
          code: "unsafe_custom_instruction",
          detail: "Hướng dẫn tùy chỉnh chứa nội dung không phù hợp",
        });
      }
      if (b.model !== undefined && b.model !== null) {
        if (!(await modelAllowed(String(b.model))))
          return sendJson(res, 400, { code: "model_not_allowed", detail: "Model không nằm trong danh sách được hỗ trợ" });
      }
      saveSettings({
        model: b.model,
        style: b.style,
        custom_instruction: customInstruction,
        deep_think: b.deepThink,
        web_search: b.webSearch,
      }, authUser.id);
      const s = getSettings(authUser.id);
      return sendJson(res, 200, { model: s.model, style: s.style, deepThink: s.deep_think === "1", webSearch: s.web_search !== "0", customInstruction: s.custom_instruction || "" });
    }
    if (req.method === "GET" && route === "/api/models") {
      return await handleModels(req, res);
    }
    if (route === "/api/models/probe" && req.method === "POST") {
      return await handleProbeModels(req, res);
    }
    if (route === "/api/sessions" && req.method === "POST") {
      const authUser = getAuthUser(req);
      if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
      const b = await readJson(req);
      return sendJson(res, 201, createSession(b.title, authUser.id));
    }
    if (route === "/api/sessions" && req.method === "GET") {
      const authUser = getAuthUser(req);
      if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
      return sendJson(res, 200, { sessions: listSessions(authUser.id) });
    }
    const sessionMatch = route.match(/^\/api\/sessions\/([^/]+)$/);
    if (sessionMatch) {
      const authUser = getAuthUser(req);
      if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
      const sid = sessionMatch[1];
      if (req.method === "GET") {
        const data = getSession(sid, authUser.id);
        if (!data) return sendJson(res, 404, { detail: "Không tìm thấy đoạn chat" });
        return sendJson(res, 200, data);
      }
      if (req.method === "DELETE") {
        if (!deleteSession(sid, authUser.id)) return sendJson(res, 404, { detail: "Không tìm thấy đoạn chat" });
        return sendJson(res, 200, { ok: true });
      }
    }
    if (route === "/api/chat/stream" && req.method === "POST") {
      return await handleChatStream(req, res);
    }
    if (route === "/api/coding/me" && req.method === "GET") {
      const authUser = getAuthUser(req);
      if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Chưa đăng nhập" });
      return sendJson(res, 200, { user: authUser });
    }
    if (route === "/api/coding/models" && req.method === "GET") {
      const authUser = getAuthUser(req);
      if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
      const allowed = await resolveAllowedModels();
      return sendJson(res, 200, { data: [...allowed].map((id) => ({ id, object: "model" })) });
    }
    if (route === "/api/coding/memory" && req.method === "GET") {
      const authUser = getAuthUser(req);
      if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
      try {
        const mem = codingMemory.formatMemoryForDisplay(authUser.id);
        return sendJson(res, 200, { memory: mem.memory || "", user: mem.user || "" });
      } catch {
        return sendJson(res, 200, { memory: "", user: "" });
      }
    }
    if (route === "/api/coding/search" && req.method === "GET") {
      const authUser = getAuthUser(req);
      if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
      const q = String(new URL(req.url, "http://localhost").searchParams.get("q") || "");
      if (q.trim().length < 2) return sendJson(res, 200, { results: [] });
      try {
        const rows = codingDb.searchSessions(authUser.id, q, 20);
        const results = rows.map((r) => ({
          sessionId: r.sessionId,
          title: r.title || "",
          snippet: String(r.snippet || "").replace(/<<|>>/g, ""),
          createdAt: r.createdAt || r.created_at || "",
        }));
        return sendJson(res, 200, { results });
      } catch {
        return sendJson(res, 200, { results: [] });
      }
    }
    if (route === "/api/coding/chat/stream" && req.method === "POST") {
      return await handleCodingChat(req, res);
    }
    const codingApprovalMatch = route.match(/^\/api\/coding\/approvals\/([^/]+)$/);
    if (codingApprovalMatch && req.method === "POST") {
      const authUser = getAuthUser(req);
      if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
      const b = await readJson(req);
      const approvalId = codingApprovalMatch[1];
      if (shellApprovals.has(approvalId)) {
        shellApprovals.get(approvalId).decision = b.decision === "deny" ? "deny" : "allow";
        return sendJson(res, 200, { ok: true });
      }
      const ok = resolveApproval(approvalId, b.decision !== "deny");
      return sendJson(res, ok ? 200 : 404, ok ? { ok: true } : { detail: "Không tìm thấy yêu cầu duyệt" });
    }
    if (route === "/api/coding/sessions" && req.method === "GET") {
      const authUser = getAuthUser(req);
      if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
      return sendJson(res, 200, { sessions: codingDb.listSessions(authUser.id) });
    }
    const codingSessionMatch = route.match(/^\/api\/coding\/sessions\/([^/]+)$/);
    if (codingSessionMatch) {
      const authUser = getAuthUser(req);
      if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
      const sid = codingSessionMatch[1];
      if (req.method === "PATCH") {
        const b = await readJson(req);
        const title = String(b.title || "").trim().slice(0, 80);
        if (!title) return sendJson(res, 400, { detail: "Thiếu tiêu đề" });
        if (!codingDb.renameSession(sid, authUser.id, title))
          return sendJson(res, 404, { detail: "Không tìm thấy phiên làm việc" });
        return sendJson(res, 200, { ok: true, title });
      }
      if (req.method === "GET") {
        const session = codingDb.getSessionOwned(sid, authUser.id);
        if (!session) return sendJson(res, 404, { detail: "Không tìm thấy phiên làm việc" });
        return sendJson(res, 200, { session, events: codingDb.listEvents(sid) });
      }
      if (req.method === "DELETE") {
        if (!codingDb.deleteSession(sid, authUser.id)) return sendJson(res, 404, { detail: "Không tìm thấy phiên làm việc" });
        return sendJson(res, 200, { ok: true });
      }
    }
    if (route === "/api/coding/files" && req.method === "GET") {
      const authUser = getAuthUser(req);
      if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
      const wsRoot = resolveCodingWorkspace(new URL(req.url, "http://localhost").searchParams.get("workspace") || "");
      if (!wsRoot) return sendJson(res, 400, { code: "invalid_workspace", detail: "Thư mục workspace không tồn tại" });
      const files = [];
      const skip = new Set(["node_modules", ".git", "dist", ".next"]);
      const walkFiles = (d, rel, depth) => {
        if (depth > 6 || files.length >= 500) return;
        let entries = [];
        try { entries = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
        entries.sort((a, b) => a.name.localeCompare(b.name));
        for (const e of entries) {
          if (files.length >= 500) return;
          if (skip.has(e.name)) continue;
          const childRel = rel ? rel + "/" + e.name : e.name;
          if (e.isDirectory()) walkFiles(path.join(d, e.name), childRel, depth + 1);
          else if (e.isFile()) files.push(childRel);
        }
      };
      walkFiles(wsRoot, "", 0);
      return sendJson(res, 200, { files });
    }
    if (route === "/api/coding/commands" && req.method === "GET") {
      const authUser = getAuthUser(req);
      if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
      const wsRoot = resolveCodingWorkspace(new URL(req.url, "http://localhost").searchParams.get("workspace") || "");
      if (!wsRoot) return sendJson(res, 400, { code: "invalid_workspace", detail: "Thư mục workspace không tồn tại" });
      return sendJson(res, 200, { commands: discoverCodingCommands(wsRoot) });
    }
    if (route === "/api/coding/read-file" && req.method === "GET") {
      const authUser = getAuthUser(req);
      if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
      const qs = new URL(req.url, "http://localhost").searchParams;
      const wsRoot = resolveCodingWorkspace(qs.get("workspace") || "");
      if (!wsRoot) return sendJson(res, 400, { code: "invalid_workspace", detail: "Thư mục workspace không tồn tại" });
      const filePath = String(qs.get("path") || "");
      if (!filePath) return sendJson(res, 400, { code: "invalid_input", detail: "Thiếu đường dẫn file" });
      try {
        const content = await codingTools.readTool(wsRoot, {
          path: filePath,
          offset: qs.get("offset") ? Number(qs.get("offset")) : undefined,
          limit: qs.get("limit") ? Number(qs.get("limit")) : undefined,
        });
        return sendJson(res, 200, { path: filePath, content });
      } catch (e) {
        return sendJson(res, 400, { code: "read_failed", detail: "Không đọc được file đã gắn" });
      }
    }
    if (route === "/api/coding/commands/shell" && req.method === "POST") {
      const authUser = getAuthUser(req);
      if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
      const b = await readJson(req);
      const wsRoot = resolveCodingWorkspace(b.workspace || "");
      if (!wsRoot) return sendJson(res, 400, { code: "invalid_workspace", detail: "Thư mục workspace không tồn tại" });
      const command = String(b.command || "").trim();
      if (!command) return sendJson(res, 400, { code: "invalid_input", detail: "Thiếu lệnh shell" });
      if (b.approvalId) {
        const entry = shellApprovals.get(String(b.approvalId));
        if (!entry) return sendJson(res, 404, { code: "approval_not_found", detail: "Không tìm thấy yêu cầu duyệt" });
        shellApprovals.delete(String(b.approvalId));
        if (entry.decision !== "allow") return sendJson(res, 200, { status: "denied" });
        const output = await codingTools.runCommand(entry.workspaceRoot, { command: entry.command });
        return sendJson(res, 200, { status: "completed", output });
      }
      const mode = ["ask", "auto", "accept"].includes(b.permissionMode) ? b.permissionMode : "ask";
      const perm = evaluateCodingPermission("shell", { command }, { profile: "build", mode, workspaceRoot: wsRoot });
      if (perm.effect === "deny")
        return sendJson(res, 403, { code: "shell_denied", detail: perm.reason || "Lệnh bị chặn" });
      if (perm.effect === "ask") {
        const approvalId = crypto.randomUUID();
        shellApprovals.set(approvalId, { decision: null, workspaceRoot: wsRoot, command });
        return sendJson(res, 200, { status: "approval_required", approvalId, command, reason: perm.reason || "" });
      }
      const output = await codingTools.runCommand(wsRoot, { command });
      return sendJson(res, 200, { status: "completed", output });
    }
    const codingClearMatch = route.match(/^\/api\/coding\/sessions\/([^/]+)\/clear$/);
    if (codingClearMatch && req.method === "POST") {
      const authUser = getAuthUser(req);
      if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
      if (!codingDb.getSessionOwned(codingClearMatch[1], authUser.id))
        return sendJson(res, 404, { detail: "Không tìm thấy phiên làm việc" });
      codingDb.appendEvent(codingClearMatch[1], "context_marker", { payload: { kind: "clear" } });
      return sendJson(res, 200, { ok: true });
    }
    const codingCompactMatch = route.match(/^\/api\/coding\/sessions\/([^/]+)\/compact$/);
    if (codingCompactMatch && req.method === "POST") {
      const authUser = getAuthUser(req);
      if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
      const sid = codingCompactMatch[1];
      const session = codingDb.getSessionOwned(sid, authUser.id);
      if (!session) return sendJson(res, 404, { detail: "Không tìm thấy phiên làm việc" });
      const events = codingDb.listEvents(sid);
      let startIdx = 0;
      events.forEach((e, i) => { if (e.kind === "context_marker" || e.kind === "context_summary") startIdx = i + 1; });
      const texts = events.slice(startIdx).filter((e) => e.kind === "text" && (e.role === "user" || e.role === "assistant"));
      if (texts.length < 2) return sendJson(res, 200, { summary: null, note: "Chưa có nhiều ngữ cảnh để tóm tắt" });
      const transcript = texts.map((e) => `${e.role === "user" ? "Người dùng" : "AI"}: ${e.content}`).join("\n\n").slice(-12000);
      const resolvedCompact = (await providersSvc.resolveProvider(session.model).catch(() => null))
        || (await providersSvc.resolveProvider("nvidia/minimaxai/minimax-m3.1-flash").catch(() => null));
      if (!resolvedCompact) return sendJson(res, 502, { detail: "Không tóm tắt được lúc này" });
      try {
        const compactMessages = [
          { role: "system", content: "Summarize the conversation below into one short paragraph in Vietnamese, keeping: the goal, files read/edited, important decisions, outstanding errors, and the next step. Add no new information and no greetings." },
          { role: "user", content: transcript },
        ];
        const compactCall = () => providersSvc.callChatCompletion({
          provider: resolvedCompact.provider, model: resolvedCompact.modelId,
          messages: compactMessages, temperature: 0.3, maxTokens: 1000, timeoutMs: 60000,
        });
        let up = await compactCall();
        if ((up.status === 429 || up.status === 503) && !req.socket?.destroyed) {
          await new Promise((r) => setTimeout(r, 4000));
          up = await compactCall();
        }
        if (!up.ok) return sendJson(res, 502, { detail: "Không tóm tắt được lúc này" });
        const summary = String(up.json?.choices?.[0]?.message?.content || "").trim();
        if (!summary) return sendJson(res, 502, { detail: "Không tóm tắt được lúc này" });
        codingDb.appendEvent(sid, "context_summary", { payload: { summary } });
        codingDb.setSessionSystemPrompt(sid, ""); // lượt sau đóng băng lại prompt với ngữ cảnh mới sau khi nén
        return sendJson(res, 200, { summary });
      } catch {
        return sendJson(res, 502, { detail: "Không tóm tắt được lúc này" });
      }
    }

    const codingQuestionMatch = route.match(/^\/api\/coding\/questions\/([^/]+)$/);
    if (codingQuestionMatch && req.method === "POST") {
      const authUser = getAuthUser(req);
      if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
      const b = await readJson(req);
      const ok = resolveQuestion(codingQuestionMatch[1], String(b.answer || ""));
      return sendJson(res, ok ? 200 : 404, ok ? { ok: true } : { detail: "Không tìm thấy câu hỏi đang chờ" });
    }
    if (route === "/api/coding/btw" && req.method === "POST") {
      const authUser = getAuthUser(req);
      if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
      const b = await readJson(req);
      const question = String(b.question || "").trim().slice(0, 4000);
      if (!question) return sendJson(res, 400, { code: "invalid_input", detail: "Thiếu câu hỏi" });
      let history = [];
      let sessionModel = "";
      if (b.sessionId) {
        const ses = codingDb.getSessionOwned(String(b.sessionId), authUser.id);
        if (!ses) return sendJson(res, 404, { detail: "Không tìm thấy phiên làm việc" });
        sessionModel = ses.model || "";
        const evs = codingDb.listEvents(ses.id);
        let st = 0, summ = null;
        evs.forEach((e, i) => {
          if (e.kind === "context_marker" && e.payload?.kind === "clear") { st = i + 1; summ = null; }
          if (e.kind === "context_summary") { st = i + 1; summ = e.payload?.summary || null; }
        });
        history = [
          ...(summ ? [{ role: "user", content: `Tóm tắt ngữ cảnh trước đó:\n${summ}` }] : []),
          ...evs.slice(st).filter((e) => e.kind === "text" && (e.role === "user" || e.role === "assistant")).slice(-12)
            .map((e) => ({ role: e.role, content: String(e.content || "").slice(0, 3000) })),
        ];
      }
      const resolvedBtw = (await providersSvc.resolveProvider(String(b.model || "")).catch(() => null))
        || (await providersSvc.resolveProvider(sessionModel).catch(() => null))
        || (await providersSvc.resolveProvider("nvidia/minimaxai/minimax-m3.1-flash").catch(() => null));
      if (!resolvedBtw) return sendJson(res, 502, { detail: "Chưa hỏi nhanh được lúc này. Vui lòng thử lại sau ít phút." });
      try {
        const answer = (await providersSvc.callSimpleChat(resolvedBtw.provider, resolvedBtw.modelId, [
          { role: "system", content: "This is a quick side question during ongoing work. Answer briefly based on the conversation context given; if the context is insufficient, say so and answer cautiously from general knowledge. Never mention that this is a side question." },
          ...history,
          { role: "user", content: question },
        ], { maxTokens: 1500, temperature: 0.3, timeoutMs: 60000 })).trim();
        if (!answer) return sendJson(res, 502, { detail: "Chưa hỏi nhanh được lúc này. Vui lòng thử lại sau ít phút." });
        return sendJson(res, 200, { answer });
      } catch {
        return sendJson(res, 502, { detail: "Chưa hỏi nhanh được lúc này. Vui lòng thử lại sau ít phút." });
      }
    }

    const codingForkMatch = route.match(/^\/api\/coding\/sessions\/([^/]+)\/fork$/);
    if (codingForkMatch && req.method === "POST") {
      const authUser = getAuthUser(req);
      if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
      const copy = codingDb.forkSession(codingForkMatch[1], authUser.id);
      if (!copy) return sendJson(res, 404, { detail: "Không tìm thấy phiên làm việc" });
      return sendJson(res, 200, { session: copy });
    }
    const codingUndoMatch = route.match(/^\/api\/coding\/sessions\/([^/]+)\/(undo|redo)$/);
    if (codingUndoMatch && req.method === "POST") {
      const authUser = getAuthUser(req);
      if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
      const sid = codingUndoMatch[1];
      const action = codingUndoMatch[2];
      const session = codingDb.getSessionOwned(sid, authUser.id);
      if (!session) return sendJson(res, 404, { detail: "Không tìm thấy phiên làm việc" });
      const events = codingDb.listEvents(sid);
      const snapshots = events.filter((e) => e.kind === "undo_snapshot" && Array.isArray(e.payload?.files));
      const undone = new Set();
      for (const e of events) {
        if (e.kind !== "undo_marker") continue;
        const snapId = e.payload?.snapshotId;
        if (e.payload?.action === "undo") undone.add(snapId);
        else if (e.payload?.action === "redo") undone.delete(snapId);
      }
      const target = action === "undo"
        ? [...snapshots].reverse().find((e) => !undone.has(e.id))
        : [...snapshots].reverse().find((e) => undone.has(e.id));
      if (!target) return sendJson(res, 200, { status: "nothing", detail: action === "undo" ? "Không có lượt sửa nào để hoàn tác trong phiên này." : "Không có lượt nào vừa hoàn tác để làm lại." });
      const restored = [];
      for (const f of target.payload.files) {
        const rel = String(f.path || "");
        if (!rel || rel.includes("..")) continue;
        const value = action === "undo" ? f.before : f.after;
        try {
          const { abs } = codingTools.resolveInWorkspace(session.workspace, rel);
          if (value === null || value === undefined) { fs.rmSync(abs, { force: true }); }
          else { fs.mkdirSync(path.dirname(abs), { recursive: true }); fs.writeFileSync(abs, String(value), "utf8"); }
          restored.push(rel);
        } catch {}
      }
      codingDb.appendEvent(sid, "undo_marker", { payload: { snapshotId: target.id, action } });
      return sendJson(res, 200, { status: "done", action, files: restored });
    }
    const codingJobMatch = route.match(/^\/api\/coding\/jobs\/([^/]+)(\/kill)?$/);
    if (codingJobMatch && (req.method === "GET" || req.method === "POST")) {
      const authUser = getAuthUser(req);
      if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
      const jobId = codingJobMatch[1];
      if (codingJobMatch[2] === "/kill") {
        if (req.method !== "POST") return sendJson(res, 405, { detail: "Phương thức không được hỗ trợ" });
        const job = backgroundJobs.killJob(jobId, authUser.id);
        if (!job) return sendJson(res, 404, { detail: "Không tìm thấy lệnh nền" });
        return sendJson(res, 200, { job });
      }
      if (req.method !== "GET") return sendJson(res, 405, { detail: "Phương thức không được hỗ trợ" });
      const job = backgroundJobs.getJob(jobId, authUser.id);
      if (!job) return sendJson(res, 404, { detail: "Không tìm thấy lệnh nền" });
      return sendJson(res, 200, { job: backgroundJobs.publicJob(job) });
    }
    const codingGoalMatch = route.match(/^\/api\/coding\/sessions\/([^/]+)\/goal$/);
    if (codingGoalMatch && req.method === "POST") {
      const authUser = getAuthUser(req);
      if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
      const sid = codingGoalMatch[1];
      if (!codingDb.getSessionOwned(sid, authUser.id))
        return sendJson(res, 404, { detail: "Không tìm thấy phiên làm việc" });
      const b = await readJson(req);
      const action = String(b.action || "set");
      const goal = String(b.goal || "").trim().slice(0, 2000);
      if (action === "set") {
        if (!goal) return sendJson(res, 400, { code: "invalid_input", detail: "Thiếu nội dung mục tiêu" });
        codingDb.appendEvent(sid, "goal_marker", { payload: { goal, status: "active" } });
        return sendJson(res, 200, { ok: true, status: "active", goal });
      }
      if (!["pause", "resume", "clear"].includes(action))
        return sendJson(res, 400, { code: "invalid_input", detail: "Hành động không hợp lệ" });
      const evs = codingDb.listEvents(sid);
      let curGoal = "", curStatus = "";
      for (const e of evs) if (e.kind === "goal_marker") { curGoal = e.payload?.goal || ""; curStatus = e.payload?.status || ""; }
      if (action === "pause") {
        codingDb.appendEvent(sid, "goal_marker", { payload: { goal: curGoal, status: "paused" } });
        return sendJson(res, 200, { ok: true, status: "paused", goal: curGoal });
      }
      if (action === "resume") {
        if (!curGoal) return sendJson(res, 400, { code: "no_goal", detail: "Phiên này chưa có mục tiêu nào để tiếp tục" });
        codingDb.appendEvent(sid, "goal_marker", { payload: { goal: curGoal, status: "active" } });
        return sendJson(res, 200, { ok: true, status: "active", goal: curGoal });
      }
      codingDb.appendEvent(sid, "goal_marker", { payload: { goal: "", status: "cleared" } });
      return sendJson(res, 200, { ok: true, status: "cleared", goal: "" });
    }
    if (route === "/api/coding/schedules" && req.method === "GET") {
      const authUser = getAuthUser(req);
      if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
      return sendJson(res, 200, { schedules: codingDb.listSchedules(authUser.id) });
    }
    if (route === "/api/coding/schedules" && req.method === "POST") {
      const authUser = getAuthUser(req);
      if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
      const b = await readJson(req);
      const prompt = String(b.prompt || "").trim().slice(0, 4000);
      const runAt = Math.floor(Number(b.runAt) || 0);
      if (!prompt) return sendJson(res, 400, { code: "invalid_input", detail: "Thiếu nội dung hẹn giờ" });
      if (!runAt || runAt < Date.now() - 60000 || runAt > Date.now() + 30 * 24 * 3600 * 1000)
        return sendJson(res, 400, { code: "invalid_input", detail: "Thời điểm hẹn không hợp lệ" });
      const wsRoot = resolveCodingWorkspace(b.workspace || "");
      if (!wsRoot) return sendJson(res, 400, { code: "invalid_workspace", detail: "Thư mục workspace không tồn tại" });
      let sessionId = "";
      if (b.sessionId) {
        if (!codingDb.getSessionOwned(String(b.sessionId), authUser.id))
          return sendJson(res, 404, { detail: "Không tìm thấy phiên làm việc" });
        sessionId = String(b.sessionId);
      }
      const allowed = await resolveAllowedModels();
      const schedule = codingDb.createSchedule({
        userId: authUser.id, sessionId, workspace: wsRoot, prompt,
        profile: ["build", "plan", "explore"].includes(b.profile) ? b.profile : "build",
        mode: ["ask", "auto", "accept"].includes(b.mode) ? b.mode : "ask",
        model: allowed.has(String(b.model || "")) ? String(b.model) : "",
        runAt,
      });
      return sendJson(res, 201, { schedule });
    }
    const codingScheduleActionMatch = route.match(/^\/api\/coding\/schedules\/([^/]+)\/(pause|resume|delete)$/);
    if (codingScheduleActionMatch && req.method === "POST") {
      const authUser = getAuthUser(req);
      if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
      const id = codingScheduleActionMatch[1];
      const act = codingScheduleActionMatch[2];
      if (act === "delete") {
        const ok = codingDb.deleteSchedule(id, authUser.id);
        return sendJson(res, ok ? 200 : 404, ok ? { ok: true } : { detail: "Không tìm thấy lịch hẹn" });
      }
      const updated = codingDb.setScheduleStatus(id, authUser.id, act === "pause" ? "paused" : "active");
      if (!updated) return sendJson(res, 404, { detail: "Không tìm thấy lịch hẹn" });
      return sendJson(res, 200, { schedule: updated });
    }
    if (route === "/api/coding/mcp/status" && req.method === "GET") {
      const authUser = getAuthUser(req);
      if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
      try {
        const servers = await mcpClient.getStatusDetailed();
        return sendJson(res, 200, { servers });
      } catch {
        return sendJson(res, 502, { detail: "Chưa xem được trạng thái MCP lúc này" });
      }
    }
    const codingPreviewMatch = route.match(/^\/api\/coding\/preview\/(\d+)(\/.*)?$/);
    if (codingPreviewMatch) {
      return await handlePreviewProxy(req, res, codingPreviewMatch, { sendJson, readBody });
    }
    if (req.method === "GET" || req.method === "HEAD") {
      return serveStatic(req, res, pathname);
    }
    return sendJson(res, 404, { detail: "Not found" });
  } catch (e) {
    console.error("[server]", e);
    if (!res.headersSent) sendJson(res, 500, { detail: String(e.message || e) });
    else res.end();
  }
});



startScheduleTimer(() => server.address()?.port || 8080);

// Tải mới HTTP catalog kỹ năng toàn cục trong nền (best-effort, không chặn khởi động)
codingSkills.refreshSkillSources(null).catch(() => {});

server.listen(PORT, HOST, () => {
  console.log(`Chatbot full-stack (Node.js) đang chạy tại http://${HOST}:${PORT}  (Ctrl+C để dừng)`);
  console.log(`Database: ${DB_PATH}`);
  console.log("API key phía server (dotenv):", (process.env.NVIDIA_API_KEY || "").trim()
    ? "ĐÃ CÓ — tin nhắn sẽ đi qua máy chủ tới NVIDIA"
    : "chưa có — tạo file .env theo .env.example rồi khởi động lại server");
});
