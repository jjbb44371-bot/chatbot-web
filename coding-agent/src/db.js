"use strict";
/* ===== Database riêng của coding-agent (SQLite) =====
   sessions: mỗi phiên làm việc gắn với tài khoản chatbot (user_id dùng chung).
   events: toàn bộ timeline — tin nhắn chữ và các bước công cụ (parts),
   lưu dạng JSON để giao diện dựng lại đúng thứ tự khi mở lại phiên. */
import fs from "node:fs";
import { fileURLToPath } from "node:url";
const __dirname = path.dirname(fileURLToPath(import.meta.url));
import path from "node:path";
import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";

const ROOT_DIR = path.join(__dirname, "..");
const DB_PATH = path.join(ROOT_DIR, "data", "coding.db");
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new DatabaseSync(DB_PATH);
db.exec("PRAGMA journal_mode = WAL;");
db.exec("PRAGMA foreign_keys = ON;");
db.exec(`
  CREATE TABLE IF NOT EXISTS sessions (
    id         TEXT PRIMARY KEY,
    user_id    INTEGER NOT NULL,
    username   TEXT NOT NULL DEFAULT '',
    workspace  TEXT NOT NULL DEFAULT '',
    profile    TEXT NOT NULL DEFAULT 'build',
    mode       TEXT NOT NULL DEFAULT 'ask',
    model      TEXT NOT NULL DEFAULT '',
    title      TEXT NOT NULL DEFAULT 'Phiên làm việc mới',
    system_prompt TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS events (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
    kind       TEXT NOT NULL,
    role       TEXT NOT NULL DEFAULT '',
    content    TEXT NOT NULL DEFAULT '',
    payload    TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_events_session ON events(session_id, id);
  CREATE TABLE IF NOT EXISTS schedules (
    id         TEXT PRIMARY KEY,
    user_id    INTEGER NOT NULL,
    session_id TEXT NOT NULL DEFAULT '',
    workspace  TEXT NOT NULL DEFAULT '',
    prompt     TEXT NOT NULL DEFAULT '',
    profile    TEXT NOT NULL DEFAULT 'build',
    mode       TEXT NOT NULL DEFAULT 'ask',
    model      TEXT NOT NULL DEFAULT '',
    run_at     INTEGER NOT NULL,
    status     TEXT NOT NULL DEFAULT 'active',
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_schedules_due ON schedules(status, run_at);
`);
// Migration cho database đã tồn tại: thêm cột đóng băng system prompt theo phiên
try { db.exec("ALTER TABLE sessions ADD COLUMN system_prompt TEXT NOT NULL DEFAULT ''"); } catch {}

const nowIso = () => new Date().toISOString().replace(/\.\d+Z$/, "Z");

const stmtCreateSession = db.prepare(
  "INSERT INTO sessions(id,user_id,username,workspace,profile,mode,model,title,system_prompt,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)"
);
const stmtGetSession = db.prepare("SELECT * FROM sessions WHERE id = ?");
const stmtListSessions = db.prepare("SELECT * FROM sessions WHERE user_id = ? ORDER BY updated_at DESC");
const stmtTouchSession = db.prepare("UPDATE sessions SET updated_at = ?, workspace = ?, profile = ?, mode = ?, model = ? WHERE id = ?");
const stmtSetTitle = db.prepare("UPDATE sessions SET title = ? WHERE id = ?");
const stmtDeleteEvents = db.prepare("DELETE FROM events WHERE session_id = ?");
const stmtDeleteSession = db.prepare("DELETE FROM sessions WHERE id = ?");
const stmtInsertEvent = db.prepare(
  "INSERT INTO events(session_id,kind,role,content,payload,created_at) VALUES(?,?,?,?,?,?)"
);
const stmtListEvents = db.prepare("SELECT * FROM events WHERE session_id = ? ORDER BY id");

function createSession({ userId, username, workspace, profile, mode, model, title, systemPrompt }) {
  const id = crypto.randomUUID();
  const ts = nowIso();
  stmtCreateSession.run(id, userId, username || "", workspace || "", profile || "build", mode || "ask", model || "", (title || "Phiên làm việc mới").slice(0, 80), systemPrompt || "", ts, ts);
  return stmtGetSession.get(id);
}
function setSessionSystemPrompt(id, value) {
  db.prepare("UPDATE sessions SET system_prompt = ? WHERE id = ?").run(String(value || ""), id);
}
function getSessionOwned(id, userId) {
  const s = stmtGetSession.get(id);
  return s && s.user_id === userId ? s : null;
}
function listSessions(userId) {
  return stmtListSessions.all(userId);
}
function listEvents(sessionId) {
  return stmtListEvents.all(sessionId).map((e) => ({
    ...e,
    payload: safeParse(e.payload),
  }));
}
function safeParse(s) { try { return JSON.parse(s || "{}"); } catch { return {}; } }
function appendEvent(sessionId, kind, { role = "", content = "", payload = {} } = {}) {
  const ts = nowIso();
  const info = stmtInsertEvent.run(sessionId, kind, role, String(content || "").slice(0, 64000), JSON.stringify(payload).slice(0, 64000), ts);
  stmtTouchSession.run(ts,
    stmtGetSession.get(sessionId)?.workspace || "",
    stmtGetSession.get(sessionId)?.profile || "build",
    stmtGetSession.get(sessionId)?.mode || "ask",
    stmtGetSession.get(sessionId)?.model || "",
    sessionId);
  return Number(info.lastInsertRowid);
}
function updateSessionMeta(sessionId, { workspace, profile, mode, model }) {
  const s = stmtGetSession.get(sessionId);
  if (!s) return;
  stmtTouchSession.run(nowIso(), workspace ?? s.workspace, profile ?? s.profile, mode ?? s.mode, model ?? s.model, sessionId);
}
function setSessionTitleIfEmpty(sessionId, title) {
  const s = stmtGetSession.get(sessionId);
  if (s && s.title === "Phiên làm việc mới") stmtSetTitle.run(String(title).slice(0, 60), sessionId);
}
function renameSession(id, userId, title) {
  const t = String(title || "").trim().slice(0, 80);
  if (!t || !getSessionOwned(id, userId)) return false;
  db.prepare("UPDATE sessions SET title = ? WHERE id = ? AND user_id = ?").run(t, id, userId);
  return true;
}
function forkSession(id, userId) {
  const src = getSessionOwned(id, userId);
  if (!src) return null;
  const copy = createSession({
    userId: src.user_id, username: src.username, workspace: src.workspace,
    profile: src.profile, mode: src.mode, model: src.model,
    title: (src.title || "Phiên làm việc mới") + " (bản sao)",
  });
  for (const e of stmtListEvents.all(id))
    stmtInsertEvent.run(copy.id, e.kind, e.role || "", e.content || "", e.payload || "{}", e.created_at);
  return copy;
}
function deleteSession(id, userId) {
  if (!getSessionOwned(id, userId)) return false;
  stmtDeleteEvents.run(id);
  return stmtDeleteSession.run(id).changes > 0;
}

const stmtGetSchedule = db.prepare("SELECT * FROM schedules WHERE id = ?");
function resolveScheduleId(idOrPrefix, userId) {
  const raw = String(idOrPrefix || "");
  const direct = stmtGetSchedule.get(raw);
  if (direct && direct.user_id === userId) return direct;
  const rows = db.prepare("SELECT * FROM schedules WHERE user_id = ? AND id LIKE ? ORDER BY created_at DESC LIMIT 2").all(userId, raw + "%");
  return rows.length === 1 ? rows[0] : null;
}
function createSchedule(data) {
  const id = crypto.randomUUID();
  db.prepare("INSERT INTO schedules(id,user_id,session_id,workspace,prompt,profile,mode,model,run_at,status,created_at) VALUES(?,?,?,?,?,?,?,?,?,'active',?)")
    .run(id, data.userId, data.sessionId || "", data.workspace || "", String(data.prompt || "").slice(0, 4000),
      data.profile || "build", data.mode || "ask", data.model || "", Math.floor(Number(data.runAt) || 0), nowIso());
  return stmtGetSchedule.get(id);
}
function listSchedules(userId) {
  return db.prepare("SELECT * FROM schedules WHERE user_id = ? ORDER BY run_at ASC").all(userId);
}
function setScheduleStatus(idOrPrefix, userId, status) {
  const row = resolveScheduleId(idOrPrefix, userId);
  if (!row) return null;
  db.prepare("UPDATE schedules SET status = ? WHERE id = ?").run(status, row.id);
  return stmtGetSchedule.get(row.id);
}
function deleteSchedule(idOrPrefix, userId) {
  const row = resolveScheduleId(idOrPrefix, userId);
  if (!row) return false;
  return db.prepare("DELETE FROM schedules WHERE id = ?").run(row.id).changes > 0;
}
function dueSchedules(nowMs) {
  return db.prepare("SELECT * FROM schedules WHERE status = 'active' AND run_at <= ? ORDER BY run_at ASC LIMIT 10").all(nowMs);
}

export {
  db, DB_PATH, nowIso,
  createSession, getSessionOwned, listSessions, listEvents, setSessionSystemPrompt,
  appendEvent, updateSessionMeta, setSessionTitleIfEmpty, renameSession, forkSession, deleteSession,
  createSchedule, listSchedules, resolveScheduleId, setScheduleStatus, deleteSchedule, dueSchedules,
};
