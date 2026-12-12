"use strict";
import { db } from "./db-core.js";
export function searchSessions(userId, query, limit = 20) {
  const tokens = String(query || "").match(/[\p{L}\p{N}]+/gu) || [];
  if (!tokens.length) return [];
  const lim = Math.min(100, Math.max(1, Math.floor(Number(limit) || 20)));
  const matchExpr = tokens.map((t) => '"' + t.replace(/"/g, '""') + '"').join(" OR ");
  let rows;
  try {
    rows = db.prepare(`
      SELECT s.id AS sessionId, s.title AS title,
             snippet(events_fts, 0, '<<', '>>', '...', 24) AS snippet,
             s.created_at AS createdAt,
             bm25(events_fts) AS rank
      FROM events_fts
      JOIN events e ON e.id = events_fts.rowid
      JOIN sessions s ON s.id = e.session_id
      WHERE events_fts MATCH ? AND s.user_id = ?
      ORDER BY s.created_at DESC, rank ASC
      LIMIT ?
    `).all(matchExpr, userId, lim * 5);
  } catch { return []; }
  const seen = new Set();
  const out = [];
  for (const r of rows) {
    if (seen.has(r.sessionId)) continue;
    seen.add(r.sessionId);
    out.push({
      sessionId: r.sessionId,
      title: r.title || "",
      snippet: String(r.snippet || ""),
      createdAt: r.createdAt || "",
      created_at: r.createdAt || "",
    });
    if (out.length >= lim) break;
  }
  return out;
}
