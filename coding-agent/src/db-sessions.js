"use strict";
import crypto from "node:crypto";
import { db, nowIso, stmtInsertFts, stmtCreateSession, stmtGetSession, stmtListSessions, stmtTouchSession, stmtSetTitle, stmtDeleteEvents, stmtDeleteSession, stmtInsertEvent, stmtListEvents } from "./db-core.js";
export function createSession({ userId, username, workspace, profile, mode, model, title, systemPrompt }) {
  const id = crypto.randomUUID();
  const ts = nowIso();
  stmtCreateSession.run(id, userId, username || "", workspace || "", profile || "build", mode || "ask", model || "", (title || "Phiên làm việc mới").slice(0, 80), systemPrompt || "", ts, ts);
  return stmtGetSession.get(id);
}
export function setSessionSystemPrompt(id, value) {
  db.prepare("UPDATE sessions SET system_prompt = ? WHERE id = ?").run(String(value || ""), id);
}
export function getSessionOwned(id, userId) {
  const s = stmtGetSession.get(id);
  return s && s.user_id === userId ? s : null;
}
export function listSessions(userId) {
  return stmtListSessions.all(userId);
}

export function updateSessionMeta(sessionId, { workspace, profile, mode, model }) {
  const s = stmtGetSession.get(sessionId);
  if (!s) return;
  stmtTouchSession.run(nowIso(), workspace ?? s.workspace, profile ?? s.profile, mode ?? s.mode, model ?? s.model, sessionId);
}
export function setSessionTitleIfEmpty(sessionId, title) {
  const s = stmtGetSession.get(sessionId);
  if (s && s.title === "Phiên làm việc mới") stmtSetTitle.run(String(title).slice(0, 60), sessionId);
}
export function renameSession(id, userId, title) {
  const t = String(title || "").trim().slice(0, 80);
  if (!t || !getSessionOwned(id, userId)) return false;
  db.prepare("UPDATE sessions SET title = ? WHERE id = ? AND user_id = ?").run(t, id, userId);
  return true;
}
export function forkSession(id, userId) {
  const src = getSessionOwned(id, userId);
  if (!src) return null;
  const copy = createSession({
    userId: src.user_id, username: src.username, workspace: src.workspace,
    profile: src.profile, mode: src.mode, model: src.model,
    title: (src.title || "Phiên làm việc mới") + " (bản sao)",
  });
  for (const e of stmtListEvents.all(id)) {
    const info = stmtInsertEvent.run(copy.id, e.kind, e.role || "", e.content || "", e.payload || "{}", e.created_at);
    if (stmtInsertFts && e.content) {
      try { stmtInsertFts.run(Number(info.lastInsertRowid), String(e.content)); } catch {}
    }
  }
  return copy;
}
export function deleteSession(id, userId) {
  if (!getSessionOwned(id, userId)) return false;
  try { db.prepare("DELETE FROM events_fts WHERE rowid IN (SELECT id FROM events WHERE session_id = ?)").run(id); } catch {}
  stmtDeleteEvents.run(id);
  return stmtDeleteSession.run(id).changes > 0;
}
