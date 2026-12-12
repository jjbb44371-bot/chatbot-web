"use strict";
import { nowIso, stmtInsertFts, stmtGetSession, stmtTouchSession, stmtInsertEvent, stmtListEvents } from "./db-core.js";
export function listEvents(sessionId) {
  return stmtListEvents.all(sessionId).map((e) => ({
    ...e,
    payload: safeParse(e.payload),
  }));
}
export function safeParse(s) { try { return JSON.parse(s || "{}"); } catch { return {}; } }
export function appendEvent(sessionId, kind, { role = "", content = "", payload = {} } = {}) {
  const ts = nowIso();
  const textContent = String(content || "").slice(0, 64000);
  const info = stmtInsertEvent.run(sessionId, kind, role, textContent, JSON.stringify(payload).slice(0, 64000), ts);
  if (stmtInsertFts && textContent) {
    try { stmtInsertFts.run(Number(info.lastInsertRowid), textContent); } catch {}
  }
  stmtTouchSession.run(ts,
    stmtGetSession.get(sessionId)?.workspace || "",
    stmtGetSession.get(sessionId)?.profile || "build",
    stmtGetSession.get(sessionId)?.mode || "ask",
    stmtGetSession.get(sessionId)?.model || "",
    sessionId);
  return Number(info.lastInsertRowid);
}
