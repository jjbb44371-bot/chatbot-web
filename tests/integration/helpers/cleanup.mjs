// Dọn dữ liệu test khỏi DB mặc định của dự án (mã nguồn không hỗ trợ env
// đổi thư mục dữ liệu). CHỈ xoá theo userId do test tự tạo:
//   chatbot.db: users (+ cascade tokens/sessions/messages/attachments),
//               settings theo tiền tố u<userId>:
//   coding.db:  schedules, events_fts + events + sessions của user
//   bộ.nhớ:    coding-agent/data/memory/<userId>/
// Gọi SAU khi server con đã stop() để không tranh khoá ghi với tiến trình cha.
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { PROJECT_ROOT } from "./boot-server.mjs";

export function cleanupTestUser(userId, { quiet = false } = {}) {
  const errors = [];
  const id = Number(userId);
  if (!Number.isInteger(id) || id <= 0) return errors;

  try {
    const db = new DatabaseSync(path.join(PROJECT_ROOT, "data", "chatbot.db"));
    try {
      db.exec("PRAGMA foreign_keys = ON;");
      db.prepare("DELETE FROM settings WHERE key LIKE ?").run(`u${id}:%`);
      db.prepare("DELETE FROM users WHERE id = ?").run(id);
    } finally { db.close(); }
  } catch (e) { errors.push(`chatbot.db: ${e.message}`); }

  try {
    const db = new DatabaseSync(path.join(PROJECT_ROOT, "coding-agent", "data", "coding.db"));
    try {
      try {
        db.prepare(
          "DELETE FROM events_fts WHERE rowid IN (SELECT id FROM events WHERE session_id IN (SELECT id FROM sessions WHERE user_id = ?))",
        ).run(id);
      } catch {}
      db.prepare("DELETE FROM schedules WHERE user_id = ?").run(id);
      db.prepare("DELETE FROM events WHERE session_id IN (SELECT id FROM sessions WHERE user_id = ?)").run(id);
      db.prepare("DELETE FROM sessions WHERE user_id = ?").run(id);
    } finally { db.close(); }
  } catch (e) { errors.push(`coding.db: ${e.message}`); }

  try {
    fs.rmSync(path.join(PROJECT_ROOT, "coding-agent", "data", "memory", String(id)), { recursive: true, force: true });
  } catch (e) { errors.push(`memory dir: ${e.message}`); }

  if (errors.length && !quiet) {
    console.warn(`[integration cleanup] userId=${id} dọn chưa sạch: ${errors.join("; ")}`);
  }
  return errors;
}
