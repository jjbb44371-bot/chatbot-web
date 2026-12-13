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

const MIME = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8",
  ".md": "text/plain; charset=utf-8", ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml", ".ico": "image/x-icon", ".png": "image/png",
};
const BLOCKED = new Set([".env", "server.js", "package.json", "chatbot.db", "chatbot.db-wal", "chatbot.db-shm"]);
export function serveStatic(req, res, pathname) {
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
