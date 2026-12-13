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

export const ROOT_DIR = path.join(__dirname, "..");
export const DB_PATH = path.join(ROOT_DIR, "data", "coding.db");
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

export const db = new DatabaseSync(DB_PATH);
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
  CREATE TABLE IF NOT EXISTS background_jobs (
    id           TEXT PRIMARY KEY,
    user_id      INTEGER NOT NULL,
    command_line TEXT NOT NULL DEFAULT '',
    workspace    TEXT NOT NULL DEFAULT '',
    status       TEXT NOT NULL DEFAULT 'running',
    output       TEXT NOT NULL DEFAULT '',
    exit_code    INTEGER,
    started_at   INTEGER NOT NULL,
    ended_at     INTEGER
  );
  CREATE INDEX IF NOT EXISTS idx_jobs_user ON background_jobs(user_id, started_at);
  CREATE TABLE IF NOT EXISTS team_tasks (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id  TEXT NOT NULL,
    title       TEXT NOT NULL,
    detail      TEXT NOT NULL DEFAULT '',
    assignee    TEXT NOT NULL DEFAULT '',
    status      TEXT NOT NULL DEFAULT 'pending',
    depends_on  INTEGER,
    result      TEXT NOT NULL DEFAULT '',
    created_at  INTEGER NOT NULL,
    updated_at  INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_team_tasks_session ON team_tasks(session_id, id);
  CREATE TABLE IF NOT EXISTS team_messages (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id  TEXT NOT NULL,
    from_agent  TEXT NOT NULL,
    to_agent    TEXT NOT NULL DEFAULT 'lead',
    body        TEXT NOT NULL,
    created_at  INTEGER NOT NULL,
    read_at     INTEGER
  );
  CREATE INDEX IF NOT EXISTS idx_team_messages_session ON team_messages(session_id, id);
`);
// Migration cho database đã tồn tại: thêm cột đóng băng system prompt theo phiên
try { db.exec("ALTER TABLE sessions ADD COLUMN system_prompt TEXT NOT NULL DEFAULT ''"); } catch {}
// FTS5 tìm kiếm phiên theo nội dung chat: events_fts.rowid = events.id, chỉ lập
// chỉ mục cột content (tin nhắn chữ); payload (tool parts) không lập chỉ mục.
export let stmtInsertFts = null;
try {
  db.exec("CREATE VIRTUAL TABLE IF NOT EXISTS events_fts USING fts5(content, tokenize='unicode61')");
  stmtInsertFts = db.prepare("INSERT INTO events_fts(rowid, content) VALUES(?, ?)");
  const ftsCount = db.prepare("SELECT COUNT(*) AS c FROM events_fts").get();
  if (!ftsCount || Number(ftsCount.c) === 0) {
    db.exec("INSERT INTO events_fts(rowid, content) SELECT id, content FROM events WHERE content <> ''");
  }
} catch { stmtInsertFts = null; }

export const nowIso = () => new Date().toISOString().replace(/\.\d+Z$/, "Z");

export const stmtCreateSession = db.prepare(
  "INSERT INTO sessions(id,user_id,username,workspace,profile,mode,model,title,system_prompt,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)"
);
export const stmtGetSession = db.prepare("SELECT * FROM sessions WHERE id = ?");
export const stmtListSessions = db.prepare("SELECT * FROM sessions WHERE user_id = ? ORDER BY updated_at DESC");
export const stmtTouchSession = db.prepare("UPDATE sessions SET updated_at = ?, workspace = ?, profile = ?, mode = ?, model = ? WHERE id = ?");
export const stmtSetTitle = db.prepare("UPDATE sessions SET title = ? WHERE id = ?");
export const stmtDeleteEvents = db.prepare("DELETE FROM events WHERE session_id = ?");
export const stmtDeleteSession = db.prepare("DELETE FROM sessions WHERE id = ?");
export const stmtUpsertJob = db.prepare(`
  INSERT INTO background_jobs(id,user_id,command_line,workspace,status,output,exit_code,started_at,ended_at)
  VALUES(?,?,?,?,?,?,?,?,?)
  ON CONFLICT(id) DO UPDATE SET status=excluded.status, output=excluded.output,
    exit_code=excluded.exit_code, ended_at=excluded.ended_at
`);
export const stmtGetJobRow = db.prepare("SELECT * FROM background_jobs WHERE id = ?");
export const stmtMarkJobsInterrupted = db.prepare(
  "UPDATE background_jobs SET status = 'interrupted', ended_at = ? WHERE status = 'running'"
);
export const stmtPruneOldJobs = db.prepare(
  "DELETE FROM background_jobs WHERE status != 'running' AND ended_at IS NOT NULL AND ended_at < ?"
);
export const stmtInsertEvent = db.prepare(
  "INSERT INTO events(session_id,kind,role,content,payload,created_at) VALUES(?,?,?,?,?,?)"
);
export const stmtListEvents = db.prepare("SELECT * FROM events WHERE session_id = ? ORDER BY id");
