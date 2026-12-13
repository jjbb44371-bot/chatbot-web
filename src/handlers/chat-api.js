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

export async function handleHealth(req, res) {
  return sendJson(res, 200, {
    ok: true,
    service: "chatbot-fullstack-node",
    runtime: "node " + process.version,
    database: "sqlite (node:sqlite)",
    hasServerKey: Boolean((process.env.NVIDIA_API_KEY || "").trim()),
    time: nowIso(),
  });
}
export async function handleGetSettings(req, res) {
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
export async function handlePutSettings(req, res) {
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
export async function handleListModels(req, res) {
  return await handleModels(req, res);
}
export async function handleProbeModelsRoute(req, res) {
  return await handleProbeModels(req, res);
}
export async function handleCreateChatSession(req, res) {
  const authUser = getAuthUser(req);
  if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
  const b = await readJson(req);
  return sendJson(res, 201, createSession(b.title, authUser.id));
}
export async function handleListChatSessions(req, res) {
  const authUser = getAuthUser(req);
  if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
  return sendJson(res, 200, { sessions: listSessions(authUser.id) });
}
export async function handleChatSessionById(req, res, sid) {
  const authUser = getAuthUser(req);
  if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
  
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
