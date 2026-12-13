import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import { STYLE_KEYS, screenCustomInstruction } from "./security/guardrails.js";
import { nowIso } from "./http-util.js";
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.join(__dirname, "..");
export { ROOT_DIR };
export const DB_PATH = path.join(ROOT_DIR, "data", "chatbot.db");

/* ================= Database (SQLite) ================= */
export const db = new DatabaseSync(DB_PATH);
db.exec("PRAGMA journal_mode = WAL;");
db.exec("PRAGMA foreign_keys = ON;");
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    username      TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    created_at    TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS auth_tokens (
    token       TEXT PRIMARY KEY,
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at  TEXT NOT NULL,
    expires_at  TEXT NOT NULL,
    last_used_at TEXT,
    ip          TEXT NOT NULL DEFAULT '',
    user_agent  TEXT NOT NULL DEFAULT ''
  );
  CREATE TABLE IF NOT EXISTS auth_login_attempts (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    bucket     TEXT NOT NULL,
    username   TEXT NOT NULL DEFAULT '',
    ip         TEXT NOT NULL DEFAULT '',
    success    INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_login_attempts_bucket ON auth_login_attempts(bucket, created_at);
  CREATE TABLE IF NOT EXISTS sessions (
    id         TEXT PRIMARY KEY,
    user_id    INTEGER REFERENCES users(id) ON DELETE CASCADE,
    title      TEXT NOT NULL DEFAULT 'Đoạn chat mới',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS messages (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
    role       TEXT NOT NULL CHECK (role IN ('user','assistant')),
    content    TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_messages_session ON messages(session_id, id);
  CREATE TABLE IF NOT EXISTS settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS attachments (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    message_id  INTEGER REFERENCES messages(id) ON DELETE CASCADE,
    session_id  TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
    filename    TEXT NOT NULL,
    mime_type   TEXT NOT NULL DEFAULT '',
    size_bytes  INTEGER NOT NULL DEFAULT 0,
    stored_path TEXT NOT NULL DEFAULT '',
    kind        TEXT NOT NULL DEFAULT '',
    created_at  TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_attachments_session ON attachments(session_id, id);
`);
/* Migration cho DB cũ (chưa có cột user_id trong sessions) */
if (!db.prepare("PRAGMA table_info(sessions)").all().some((c) => c.name === "user_id"))
  db.exec("ALTER TABLE sessions ADD COLUMN user_id INTEGER REFERENCES users(id) ON DELETE CASCADE");
/* Migration vòng đời token: cột lần dùng gần nhất / IP / user-agent */
for (const [col, ddl] of [
  ["last_used_at", "ALTER TABLE auth_tokens ADD COLUMN last_used_at TEXT"],
  ["ip", "ALTER TABLE auth_tokens ADD COLUMN ip TEXT NOT NULL DEFAULT ''"],
  ["user_agent", "ALTER TABLE auth_tokens ADD COLUMN user_agent TEXT NOT NULL DEFAULT ''"],
]) {
  if (!db.prepare("PRAGMA table_info(auth_tokens)").all().some((c) => c.name === col)) db.exec(ddl);
}

export const DEFAULT_SETTINGS = {
  model: "minimaxai/minimax-m3.1-flash",
  style: "friendly",
  deep_think: "0",
  web_search: "1",
  temperature: "0.7",
  custom_instruction: "",
  system_prompt:
    "Bạn là trợ lý AI thân thiện, trả lời bằng tiếng Việt rõ ràng, ngắn gọn nhưng đầy đủ. Nếu người dùng hỏi lập trình, hãy cho ví dụ code và giải thích từng bước.",
};

export const stmtGetSetting = db.prepare("SELECT value FROM settings WHERE key = ?");
export const stmtSetSetting = db.prepare(
  "INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value"
);
export function getSettings(userId = null) {
  const out = { ...DEFAULT_SETTINGS };
  const prefix = userId ? `u${userId}:` : ""; // cài đặt riêng theo từng tài khoản
  for (const key of Object.keys(DEFAULT_SETTINGS)) {
    const row = stmtGetSetting.get(prefix + key);
    if (row) out[key] = row.value;
  }
  return out;
}
export function saveSettings(data, userId = null) {
  if (!userId) return; // khách vãng lai: không lưu cài đặt phía máy chủ
  const prefix = `u${userId}:`;
  for (const key of ["model", "style", "custom_instruction", "deep_think", "web_search"]) {
    if (data[key] === undefined || data[key] === null) continue;
    if (key === "style" && !STYLE_KEYS.has(String(data[key]))) continue;
    if (key === "custom_instruction" && !screenCustomInstruction(data[key])) continue;
    let v = String(data[key]);
    if (key === "custom_instruction") v = v.slice(0, 1000);
    if (key === "deep_think" || key === "web_search") v = (data[key] === true || v === "1" || v === "true") ? "1" : "0";
    stmtSetSetting.run(prefix + key, v);
  }
  // temperature/system_prompt không còn nhận từ trình duyệt: chỉ do máy chủ
  // quyết định theo mức phong cách (xem resolveStyle), tránh bị ghi đè prompt.
}

export const stmtCreateSession = db.prepare(
  "INSERT INTO sessions(id,user_id,title,created_at,updated_at) VALUES(?,?,?,?,?)"
);
export const stmtGetSession = db.prepare("SELECT * FROM sessions WHERE id = ?");
export const stmtListSessions = db.prepare("SELECT * FROM sessions WHERE user_id = ? ORDER BY updated_at DESC");
export const stmtCountMessages = db.prepare("SELECT COUNT(*) AS c FROM messages WHERE session_id = ?");
export const stmtLastMessage = db.prepare(
  "SELECT content FROM messages WHERE session_id = ? ORDER BY id DESC LIMIT 1"
);
export const stmtListMessages = db.prepare(
  "SELECT role, content, created_at FROM messages WHERE session_id = ? ORDER BY id"
);
export const stmtInsertMessage = db.prepare(
  "INSERT INTO messages(session_id,role,content,created_at) VALUES(?,?,?,?)"
);
export const stmtTouchSession = db.prepare("UPDATE sessions SET updated_at = ? WHERE id = ?");
export const stmtSetTitle = db.prepare("UPDATE sessions SET title = ? WHERE id = ?");
export const stmtDeleteMessages = db.prepare("DELETE FROM messages WHERE session_id = ?");
export const stmtDeleteSession = db.prepare("DELETE FROM sessions WHERE id = ?");
export const stmtRecentHistory = db.prepare(
  "SELECT role, content FROM messages WHERE session_id = ? ORDER BY id DESC LIMIT ?"
);
export const stmtInsertAttachment = db.prepare(
  "INSERT INTO attachments(message_id,session_id,filename,mime_type,size_bytes,stored_path,kind,created_at) VALUES(?,?,?,?,?,?,?,?)"
);
export const stmtSessionAttachments = db.prepare(
  "SELECT id, message_id, filename AS name, mime_type AS type, size_bytes AS size, kind, created_at FROM attachments WHERE session_id = ? ORDER BY id"
);
export const UPLOADS_DIR = path.join(ROOT_DIR, "data", "uploads");

export function createSession(title, userId = null) {
  const id = crypto.randomUUID();
  const ts = nowIso();
  stmtCreateSession.run(id, userId, (title || "Đoạn chat mới").slice(0, 80), ts, ts);
  return stmtGetSession.get(id);
}
export function listSessions(userId) {
  return stmtListSessions.all(userId).map((s) => ({
    ...s,
    message_count: stmtCountMessages.get(s.id).c,
    last_message: (stmtLastMessage.get(s.id)?.content || "").slice(0, 80),
  }));
}
export function getSession(id, userId = null) {
  const session = stmtGetSession.get(id);
  if (!session || (userId != null && session.user_id !== userId)) return null;
  return {
    session,
    messages: stmtListMessages.all(id),
    attachments: stmtSessionAttachments.all(id),
  };
}
export function addMessage(sessionId, role, content, titleIfFirst) {
  const session = stmtGetSession.get(sessionId);
  if (!session) return null;
  const ts = nowIso();
  if (titleIfFirst && stmtCountMessages.get(sessionId).c === 0 && role === "user") {
    stmtSetTitle.run(titleIfFirst.slice(0, 60), sessionId);
  }
  const info = stmtInsertMessage.run(sessionId, role, content, ts);
  stmtTouchSession.run(ts, sessionId);
  return { id: Number(info.lastInsertRowid), created_at: ts };
}
export function deleteSession(id, userId = null) {
  const owned = stmtGetSession.get(id);
  if (!owned || (userId != null && owned.user_id !== userId)) return false;
  try { // xoá file đính kèm trên đĩa cho sạch
    for (const r of db.prepare("SELECT stored_path FROM attachments WHERE session_id = ?").all(id))
      fs.unlinkSync(path.join(UPLOADS_DIR, path.basename(r.stored_path)));
  } catch {}
  stmtDeleteMessages.run(id);
  return stmtDeleteSession.run(id).changes > 0;
}
export function recentHistory(id, limit = 20) {
  return stmtRecentHistory.all(id, limit).reverse();
}
/* Lịch sử khách vãng lai gửi kèm (chỉ dùng trong bộ nhớ, không lưu DB):
   chỉ nhận role user/assistant dạng chữ, cắt ngắn — không cho inject vai system. */
export function sanitizeClientHistory(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.slice(-20)
    .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .map((m) => ({ role: m.role, content: m.content.slice(0, 4000) }));
}

export const stmtCreateUser = db.prepare("INSERT INTO users(username,password_hash,created_at) VALUES(?,?,?)");
export const stmtGetUserByName = db.prepare("SELECT * FROM users WHERE username = ?");
export const stmtGetUserById = db.prepare("SELECT * FROM users WHERE id = ?");
export const stmtInsertToken = db.prepare(
  "INSERT INTO auth_tokens(token,user_id,created_at,expires_at,ip,user_agent) VALUES(?,?,?,?,?,?)"
);
export const stmtGetTokenUser = db.prepare(
  "SELECT u.id, u.username, t.token AS stored_token, t.expires_at, t.last_used_at FROM auth_tokens t JOIN users u ON u.id = t.user_id WHERE t.token = ?"
);
export const stmtDeleteToken = db.prepare("DELETE FROM auth_tokens WHERE token = ?");
export const stmtUpdateTokenHash = db.prepare("UPDATE auth_tokens SET token = ? WHERE token = ?");
export const stmtTouchToken = db.prepare("UPDATE auth_tokens SET last_used_at = ? WHERE token = ?");
export const stmtPruneExpiredTokens = db.prepare("DELETE FROM auth_tokens WHERE expires_at <= ?");
export const stmtListUserTokens = db.prepare(
  "SELECT token, created_at, expires_at, last_used_at, ip, user_agent FROM auth_tokens WHERE user_id = ? ORDER BY created_at DESC"
);
export const stmtDeleteUserToken = db.prepare("DELETE FROM auth_tokens WHERE token = ? AND user_id = ?");
export const stmtDeleteOtherUserTokens = db.prepare("DELETE FROM auth_tokens WHERE user_id = ? AND token != ?");
export const stmtUpdateUserPassword = db.prepare("UPDATE users SET password_hash = ? WHERE id = ?");
export const stmtInsertLoginAttempt = db.prepare(
  "INSERT INTO auth_login_attempts(bucket,username,ip,success,created_at) VALUES(?,?,?,?,?)"
);
export const stmtRecentLoginFailures = db.prepare(
  "SELECT created_at FROM auth_login_attempts WHERE bucket = ? AND success = 0 AND created_at >= ? ORDER BY created_at DESC"
);
export const stmtClearLoginAttempts = db.prepare("DELETE FROM auth_login_attempts WHERE bucket = ?");
export const stmtPruneLoginAttempts = db.prepare("DELETE FROM auth_login_attempts WHERE created_at < ?");
export const stmtDeleteLoginAttemptsByUsername = db.prepare("DELETE FROM auth_login_attempts WHERE username = ?");
