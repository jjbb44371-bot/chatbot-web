"use strict";
import crypto from "node:crypto";
import { db, nowIso } from "./db-core.js";
export const stmtGetSchedule = db.prepare("SELECT * FROM schedules WHERE id = ?");
export function resolveScheduleId(idOrPrefix, userId) {
  const raw = String(idOrPrefix || "");
  const direct = stmtGetSchedule.get(raw);
  if (direct && direct.user_id === userId) return direct;
  const rows = db.prepare("SELECT * FROM schedules WHERE user_id = ? AND id LIKE ? ORDER BY created_at DESC LIMIT 2").all(userId, raw + "%");
  return rows.length === 1 ? rows[0] : null;
}
export function createSchedule(data) {
  const id = crypto.randomUUID();
  db.prepare("INSERT INTO schedules(id,user_id,session_id,workspace,prompt,profile,mode,model,run_at,status,created_at) VALUES(?,?,?,?,?,?,?,?,?,'active',?)")
    .run(id, data.userId, data.sessionId || "", data.workspace || "", String(data.prompt || "").slice(0, 4000),
      data.profile || "build", data.mode || "ask", data.model || "", Math.floor(Number(data.runAt) || 0), nowIso());
  return stmtGetSchedule.get(id);
}
export function listSchedules(userId) {
  return db.prepare("SELECT * FROM schedules WHERE user_id = ? ORDER BY run_at ASC").all(userId);
}
export function setScheduleStatus(idOrPrefix, userId, status) {
  const row = resolveScheduleId(idOrPrefix, userId);
  if (!row) return null;
  db.prepare("UPDATE schedules SET status = ? WHERE id = ?").run(status, row.id);
  return stmtGetSchedule.get(row.id);
}
export function deleteSchedule(idOrPrefix, userId) {
  const row = resolveScheduleId(idOrPrefix, userId);
  if (!row) return false;
  return db.prepare("DELETE FROM schedules WHERE id = ?").run(row.id).changes > 0;
}
export function dueSchedules(nowMs) {
  return db.prepare("SELECT * FROM schedules WHERE status = 'active' AND run_at <= ? ORDER BY run_at ASC LIMIT 10").all(nowMs);
}
