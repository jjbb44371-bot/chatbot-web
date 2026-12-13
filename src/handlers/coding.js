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
import * as browserSvc from "../../coding-agent/src/services/browser.js";
import * as pluginsSvc from "../../coding-agent/src/services/plugins.js";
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
import { parseGoalBounds, parseGoalCriteria } from "../../coding-agent/src/agent/goal-review.js";

const PROFILE_INSTRUCTIONS_CODING = {
  build: "Build mode: you may edit files and run check commands within the permission granted for each operation.",
  plan: "Plan mode: analyze and propose a plan only; do not edit files or run state-changing commands.",
  explore: "Explore mode: search and read only, to answer questions about the codebase; do not edit files or run commands.",
};

export async function handleCodingChat(req, res) {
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
  let goalBounds = null;
  {
    let latestGoal = null;
    for (const e of allCodingEvents) if (e.kind === "goal_marker") latestGoal = e.payload || {};
    if (latestGoal && latestGoal.status === "active" && String(latestGoal.goal || "").trim()) {
      activeGoal = String(latestGoal.goal);
      const parsed = parseGoalBounds(activeGoal);
      const maxMinutes = Number(latestGoal.maxMinutes) > 0 ? Number(latestGoal.maxMinutes) : parsed.maxMinutes;
      goalBounds = {
        maxAttempts: Number(latestGoal.maxAttempts) > 0 ? Number(latestGoal.maxAttempts) : parsed.maxAttempts,
        maxMinutes,
        deadlineAt: Number(latestGoal.deadlineAt) > Date.now() ? Number(latestGoal.deadlineAt) : Date.now() + maxMinutes * 60000,
      };
    }
    if (typeof body.goal === "string" && body.goal.trim()) {
      activeGoal = body.goal.trim().slice(0, 2000);
      const parsed = parseGoalBounds(activeGoal);
      const deadlineAt = Date.now() + parsed.maxMinutes * 60000;
      goalBounds = { ...parsed, deadlineAt };
      codingDb.appendEvent(session.id, "goal_marker", {
        payload: {
          goal: activeGoal, status: "active", progress: 0, attempts: 0,
          criteria: parseGoalCriteria(activeGoal).map((text) => ({ text, done: false, evidence: "" })),
          maxAttempts: parsed.maxAttempts, maxMinutes: parsed.maxMinutes, deadlineAt, setAt: Date.now(),
        },
      });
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
      else if (event.type === "team.update")
        codingDb.appendEvent(session.id, "team", { payload: event.snapshot || {} });
      else if (event.type === "tool.update" && event.part)
        codingDb.appendEvent(session.id, "tool", { payload: event.part });
      else if (event.type === "approval.request")
        codingDb.appendEvent(session.id, "approval", { payload: { ...event, status: "pending" } });
      else if (event.type === "approval.resolved")
        codingDb.appendEvent(session.id, "approval", { payload: { ...event, status: "resolved" } });
      else if (event.type === "question.resolved")
        codingDb.appendEvent(session.id, "question", { payload: { question: event.question || "", options: event.options || [], answer: event.answer || "" } });
      else if (event.type === "goal.review")
        /* Checkpoint + lịch sử: mỗi lượt rà soát lưu một goal_marker với
           tiến độ, tiêu chí, kết quả kiểm tra và mốc thời gian — đóng
           phiên/mở lại đều khôi phục được từ đây. */
        codingDb.appendEvent(session.id, "goal_marker", {
          payload: {
            goal: event.goal || "", status: event.verdict === "achieved" ? "achieved" : "active",
            review: event.reason || "", verdict: event.verdict || "",
            progress: typeof event.progress === "number" ? event.progress : null,
            criteria: Array.isArray(event.criteria) ? event.criteria : null,
            attempt: event.attempt || 0, maxAttempts: event.maxAttempts || null,
            maxMinutes: event.maxMinutes || null, deadlineAt: event.deadlineAt || null,
            verifyResults: Array.isArray(event.verifyResults) ? event.verifyResults : null,
            completedAt: event.completedAt || null, at: Date.now(),
          },
        });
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
      emit, signal: abort.signal, userId: authUser.id, goal: activeGoal, goalBounds,
      team: body.team === true ? { sessionId: session.id, agentName: "lead" } : null,
      visionFallback, allowedModelIds, contextLimit,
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
export async function handleCodingMe(req, res) {
  const authUser = getAuthUser(req);
  if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Chưa đăng nhập" });
  return sendJson(res, 200, { user: authUser });
}
export async function handleCodingModels(req, res) {
  const authUser = getAuthUser(req);
  if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
  const allowed = await resolveAllowedModels();
  return sendJson(res, 200, { data: [...allowed].map((id) => ({ id, object: "model" })) });
}
export async function handleCodingMemory(req, res) {
  const authUser = getAuthUser(req);
  if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
  try {
    const mem = codingMemory.formatMemoryForDisplay(authUser.id);
    return sendJson(res, 200, { memory: mem.memory || "", user: mem.user || "" });
  } catch {
    return sendJson(res, 200, { memory: "", user: "" });
  }
}
export async function handleCodingSearch(req, res) {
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
export async function handleCodingApproval(req, res, approvalIdParam) {
  const authUser = getAuthUser(req);
  if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
  const b = await readJson(req);
  const approvalId = approvalIdParam;
  if (shellApprovals.has(approvalId)) {
    shellApprovals.get(approvalId).decision = b.decision === "deny" ? "deny" : "allow";
    return sendJson(res, 200, { ok: true });
  }
  const ok = resolveApproval(approvalId, b.decision !== "deny");
  return sendJson(res, ok ? 200 : 404, ok ? { ok: true } : { detail: "Không tìm thấy yêu cầu duyệt" });
}
export async function handleListCodingSessions(req, res) {
  const authUser = getAuthUser(req);
  if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
  return sendJson(res, 200, { sessions: codingDb.listSessions(authUser.id) });
}
export async function handleCodingSessionById(req, res, sid) {
  const authUser = getAuthUser(req);
  if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
  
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
export async function handleCodingFiles(req, res) {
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
export async function handleCodingCommands(req, res) {
  const authUser = getAuthUser(req);
  if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
  const wsRoot = resolveCodingWorkspace(new URL(req.url, "http://localhost").searchParams.get("workspace") || "");
  if (!wsRoot) return sendJson(res, 400, { code: "invalid_workspace", detail: "Thư mục workspace không tồn tại" });
  return sendJson(res, 200, { commands: discoverCodingCommands(wsRoot) });
}
export async function handleCodingReadFile(req, res) {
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
export async function handleCodingShellCommand(req, res) {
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
export async function handleCodingClear(req, res, sid) {
  const authUser = getAuthUser(req);
  if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
  if (!codingDb.getSessionOwned(sid, authUser.id))
    return sendJson(res, 404, { detail: "Không tìm thấy phiên làm việc" });
  codingDb.appendEvent(sid, "context_marker", { payload: { kind: "clear" } });
  return sendJson(res, 200, { ok: true });
}
export async function handleCodingCompact(req, res, sidParam) {
  const authUser = getAuthUser(req);
  if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
  const sid = sidParam;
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
export async function handleCodingQuestion(req, res, questionIdParam) {
  const authUser = getAuthUser(req);
  if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
  const b = await readJson(req);
  const ok = resolveQuestion(questionIdParam, String(b.answer || ""));
  return sendJson(res, ok ? 200 : 404, ok ? { ok: true } : { detail: "Không tìm thấy câu hỏi đang chờ" });
}
export async function handleCodingBtw(req, res) {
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
export async function handleCodingFork(req, res, sidParam) {
  const authUser = getAuthUser(req);
  if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
  const copy = codingDb.forkSession(sidParam, authUser.id);
  if (!copy) return sendJson(res, 404, { detail: "Không tìm thấy phiên làm việc" });
  return sendJson(res, 200, { session: copy });
}
export async function handleCodingUndoRedo(req, res, sidParam, actionParam) {
  const authUser = getAuthUser(req);
  if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
  const sid = sidParam;
  const action = actionParam;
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
  /* Undo: bản chụp mới nhất chưa bị undo. Redo: bản chụp bị undo SỚM nhất
     (làm lại theo đúng thứ tự thời gian, không nhảy cóc tới bản cuối). */
  const target = action === "undo"
    ? [...snapshots].reverse().find((e) => !undone.has(e.id))
    : snapshots.find((e) => undone.has(e.id));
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
export async function handleCodingJob(req, res, jobIdParam, killParam) {
  const authUser = getAuthUser(req);
  if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
  const jobId = jobIdParam;
  if (killParam === "/kill") {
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
export async function handleCodingGoal(req, res, sidParam) {
  const authUser = getAuthUser(req);
  if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
  const sid = sidParam;
  if (!codingDb.getSessionOwned(sid, authUser.id))
    return sendJson(res, 404, { detail: "Không tìm thấy phiên làm việc" });
  const b = await readJson(req);
  const action = String(b.action || "set");
  const goal = String(b.goal || "").trim().slice(0, 2000);
  if (action === "set") {
    if (!goal) return sendJson(res, 400, { code: "invalid_input", detail: "Thiếu nội dung mục tiêu" });
    const parsed = parseGoalBounds(goal);
    const deadlineAt = Date.now() + parsed.maxMinutes * 60000;
    const criteria = parseGoalCriteria(goal).map((text) => ({ text, done: false, evidence: "" }));
    codingDb.appendEvent(sid, "goal_marker", {
      payload: {
        goal, status: "active", progress: 0, attempts: 0, criteria,
        maxAttempts: parsed.maxAttempts, maxMinutes: parsed.maxMinutes, deadlineAt, setAt: Date.now(),
      },
    });
    return sendJson(res, 200, { ok: true, status: "active", goal, progress: 0, criteria, maxAttempts: parsed.maxAttempts, maxMinutes: parsed.maxMinutes, deadlineAt });
  }
  if (!["pause", "resume", "clear"].includes(action))
    return sendJson(res, 400, { code: "invalid_input", detail: "Hành động không hợp lệ" });
  const evs = codingDb.listEvents(sid);
  let latestMarker = null;
  for (const e of evs) if (e.kind === "goal_marker") latestMarker = e.payload || {};
  const curGoal = latestMarker?.goal || "";
  const keep = {
    goal: curGoal,
    progress: latestMarker?.progress ?? 0,
    criteria: latestMarker?.criteria || parseGoalCriteria(curGoal).map((text) => ({ text, done: false, evidence: "" })),
    attempts: latestMarker?.attempts ?? latestMarker?.attempt ?? 0,
    maxAttempts: latestMarker?.maxAttempts || parseGoalBounds(curGoal).maxAttempts,
    maxMinutes: latestMarker?.maxMinutes || parseGoalBounds(curGoal).maxMinutes,
    deadlineAt: latestMarker?.deadlineAt || null,
    verifyResults: latestMarker?.verifyResults || null,
  };
  if (action === "pause") {
    codingDb.appendEvent(sid, "goal_marker", { payload: { ...keep, status: "paused", pausedAt: Date.now() } });
    return sendJson(res, 200, { ok: true, status: "paused", goal: curGoal, progress: keep.progress, criteria: keep.criteria });
  }
  if (action === "resume") {
    if (!curGoal) return sendJson(res, 400, { code: "no_goal", detail: "Phiên này chưa có mục tiêu nào để tiếp tục" });
    /* Tiếp tục với ngân sách tươi nếu hạn cũ đã qua. */
    const deadlineAt = keep.deadlineAt && Number(keep.deadlineAt) > Date.now()
      ? Number(keep.deadlineAt)
      : Date.now() + keep.maxMinutes * 60000;
    codingDb.appendEvent(sid, "goal_marker", { payload: { ...keep, status: "active", deadlineAt, resumedAt: Date.now() } });
    return sendJson(res, 200, { ok: true, status: "active", goal: curGoal, progress: keep.progress, criteria: keep.criteria, maxAttempts: keep.maxAttempts, maxMinutes: keep.maxMinutes, deadlineAt });
  }
  codingDb.appendEvent(sid, "goal_marker", { payload: { goal: "", status: "cleared" } });
  return sendJson(res, 200, { ok: true, status: "cleared", goal: "" });
}
export async function handleListSchedules(req, res) {
  const authUser = getAuthUser(req);
  if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
  return sendJson(res, 200, { schedules: codingDb.listSchedules(authUser.id) });
}
export async function handleCreateSchedule(req, res) {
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
export async function handleScheduleAction(req, res, idParam, actParam) {
  const authUser = getAuthUser(req);
  if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
  const id = idParam;
  const act = actParam;
  if (act === "delete") {
    const ok = codingDb.deleteSchedule(id, authUser.id);
    return sendJson(res, ok ? 200 : 404, ok ? { ok: true } : { detail: "Không tìm thấy lịch hẹn" });
  }
  const updated = codingDb.setScheduleStatus(id, authUser.id, act === "pause" ? "paused" : "active");
  if (!updated) return sendJson(res, 404, { detail: "Không tìm thấy lịch hẹn" });
  return sendJson(res, 200, { schedule: updated });
}
export async function handleCodingMcpStatus(req, res) {
  const authUser = getAuthUser(req);
  if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
  try {
    const servers = await mcpClient.getStatusDetailed();
    return sendJson(res, 200, { servers });
  } catch {
    return sendJson(res, 502, { detail: "Chưa xem được trạng thái MCP lúc này" });
  }
}
export async function handleCodingPreview(req, res, port, rest) {
  const match = [undefined, String(port), rest ? "/" + String(rest).replace(/^\/+/, "") : undefined];
  return await handlePreviewProxy(req, res, match, { sendJson, readBody });
}

export async function handleMcpOAuthStart(req, res, serverName) {
  const authUser = getAuthUser(req);
  if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
  try {
    const r = await mcpClient.startOAuth(String(serverName || ""));
    return sendJson(res, 200, r);
  } catch (e) {
    return sendJson(res, 502, { detail: "Chưa bắt đầu được ủy quyền OAuth lúc này" });
  }
}

/* ===== Bảng Trình duyệt: xem trực tiếp + bàn giao quyền điều khiển ===== */
export async function handleBrowserPages(req, res) {
  const authUser = getAuthUser(req);
  if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
  return sendJson(res, 200, { pages: browserSvc.listBrowserPages() });
}

export async function handleBrowserScreenshot(req, res) {
  const authUser = getAuthUser(req);
  if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
  const pageId = String(new URL(req.url, "http://localhost").searchParams.get("pageId") || "");
  try {
    const shot = await browserSvc.browserScreenshotData(pageId);
    return sendJson(res, 200, shot);
  } catch (e) {
    return sendJson(res, 404, { detail: String(e?.message || e).slice(0, 300) });
  }
}

export async function handleBrowserControl(req, res) {
  const authUser = getAuthUser(req);
  if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
  const b = await readJson(req);
  try {
    const r = browserSvc.setBrowserControl(String(b.pageId || ""), b.action === "take" ? "user" : "agent");
    return sendJson(res, 200, { ok: true, ...r });
  } catch (e) {
    return sendJson(res, 404, { detail: String(e?.message || e).slice(0, 300) });
  }
}

export async function handleBrowserInput(req, res) {
  const authUser = getAuthUser(req);
  if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
  const b = await readJson(req);
  try {
    const r = await browserSvc.browserUserInput(b);
    return sendJson(res, r.ok === false && !r.unsupported ? 400 : 200, r);
  } catch (e) {
    return sendJson(res, 404, { detail: String(e?.message || e).slice(0, 300) });
  }
}

export async function handleCodingTeamStatus(req, res, sidParam) {
  const authUser = getAuthUser(req);
  if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
  const sid = sidParam;
  if (!codingDb.getSessionOwned(sid, authUser.id))
    return sendJson(res, 404, { detail: "Không tìm thấy phiên làm việc" });
  return sendJson(res, 200, { team: codingDb.teamSnapshot(sid, "lead") });
}

/* ===== Plugin: liệt kê / cài đặt / gỡ / bật-tắt (chỉ plugin máy chủ) ===== */
export async function handleCodingPluginsList(req, res) {
  const authUser = getAuthUser(req);
  if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
  const wsRoot = resolveCodingWorkspace(new URL(req.url, "http://localhost").searchParams.get("workspace") || "");
  try {
    const state = await pluginsSvc.loadPlugins(wsRoot || undefined);
    return sendJson(res, 200, { plugins: state.plugins, errors: state.errors });
  } catch (e) {
    return sendJson(res, 500, { detail: String(e?.message || e).slice(0, 300) });
  }
}

export async function handleCodingPluginInstall(req, res) {
  const authUser = getAuthUser(req);
  if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
  const b = await readJson(req);
  try {
    const plugin = pluginsSvc.installServerPlugin(b || {});
    return sendJson(res, 201, { ok: true, plugin });
  } catch (e) {
    return sendJson(res, e.statusCode || 400, { code: "plugin_install_failed", detail: String(e?.message || e).slice(0, 500) });
  }
}

export async function handleCodingPluginDelete(req, res, nameParam) {
  const authUser = getAuthUser(req);
  if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
  try {
    const removed = pluginsSvc.removeServerPlugin(String(nameParam || ""));
    if (!removed) return sendJson(res, 404, { detail: "Không tìm thấy plugin máy chủ này" });
    return sendJson(res, 200, { ok: true });
  } catch (e) {
    return sendJson(res, e.statusCode || 400, { detail: String(e?.message || e).slice(0, 500) });
  }
}

export async function handleCodingPluginToggle(req, res, nameParam) {
  const authUser = getAuthUser(req);
  if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
  const b = await readJson(req);
  try {
    const r = pluginsSvc.setServerPluginEnabled(String(nameParam || ""), b.enabled === true);
    if (!r) return sendJson(res, 404, { detail: "Không tìm thấy plugin máy chủ này" });
    return sendJson(res, 200, { ok: true, ...r });
  } catch (e) {
    return sendJson(res, e.statusCode || 400, { detail: String(e?.message || e).slice(0, 500) });
  }
}
