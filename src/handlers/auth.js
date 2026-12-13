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

export async function handleRegister(req, res) {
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
export async function handleLogin(req, res) {
  const b = await readJson(req);
  const username = String(b.username || "").trim();
  const password = String(b.password || "");
  const fail = () => sendJson(res, 401, { code: "invalid_credentials", detail: "Tên đăng nhập hoặc mật khẩu không đúng" });
  if (!validUsername(username) || !validPassword(password, username)) return fail();
  const user = stmtGetUserByName.get(username);
  if (!user || !verifyPassword(password, user.password_hash)) return fail();
  return sendJson(res, 200, { token: createAuthToken(user.id), user: publicUser(user) });
}
export async function handleLogout(req, res) {
  const m = (req.headers.authorization || "").match(/^Bearer\s+(.+)$/i);
  if (m) stmtDeleteToken.run(m[1].trim());
  return sendJson(res, 200, { ok: true });
}
export async function handleMe(req, res) {
  const user = getAuthUser(req);
  if (!user) return sendJson(res, 401, { code: "auth_required", detail: "Chưa đăng nhập" });
  return sendJson(res, 200, { user });
}
