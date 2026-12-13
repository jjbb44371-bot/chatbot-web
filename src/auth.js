"use strict";
import crypto from "node:crypto";
import {
  stmtCreateUser, stmtGetUserByName, stmtGetUserById, stmtInsertToken, stmtGetTokenUser,
  stmtDeleteToken, stmtUpdateTokenHash, stmtTouchToken, stmtPruneExpiredTokens, stmtListUserTokens,
} from "./db.js";
import { nowIso } from "./http-util.js";
export { stmtCreateUser, stmtGetUserByName, stmtGetUserById };
/* ================= Xác thực (đăng ký / đăng nhập) =================
   Quy tắc hợp lệ áp dụng ĐỒNG THỜI ở máy chủ (nguồn sự thật) và trình duyệt:
   gọi API trực tiếp cũng không bỏ qua được.
   Token: chuỗi ngẫu nhiên 32 byte, thời hạn 30 ngày, CHỈ lưu bản băm
   SHA-256 trong DB (lộ DB không suy ra được token dùng được); token cũ
   lưu dạng thô được tự nâng cấp lên bản băm ngay lần dùng đầu tiên. */
export const USERNAME_RE = /^[A-Za-z0-9_.-]{3,32}$/;
export const TOKEN_TTL_MS = 30 * 24 * 3600 * 1000;
export const MAX_TOKENS_PER_USER = 10;
export function validUsername(u) { return typeof u === "string" && USERNAME_RE.test(u.trim()); }
export function validPassword(p, username) {
  return typeof p === "string" && p.length >= 8 && p.length <= 128 &&
    p.trim().length > 0 && p !== username;
}

export function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString("hex");
  return `${salt}:${crypto.scryptSync(pw, salt, 64).toString("hex")}`;
}
export function verifyPassword(pw, stored) {
  const [salt, hash] = String(stored || "").split(":");
  if (!salt || !hash) return false;
  const candidate = crypto.scryptSync(pw, salt, 64);
  const expected = Buffer.from(hash, "hex");
  return candidate.length === expected.length && crypto.timingSafeEqual(candidate, expected);
}
/* Băm mật khẩu giả dùng khi tên đăng nhập không tồn tại: server luôn chạy
   scrypt một lần để thời gian phản hồi không lộ tài khoản nào có thật. */
export const DUMMY_PASSWORD_HASH = hashPassword(crypto.randomBytes(18).toString("hex"));

export function hashToken(token) {
  return crypto.createHash("sha256").update(String(token)).digest("hex");
}
function pruneAndCapUserTokens(userId) {
  const now = nowIso();
  stmtPruneExpiredTokens.run(now);
  const active = stmtListUserTokens.all(userId).filter((t) => t.expires_at > now);
  for (const extra of active.slice(MAX_TOKENS_PER_USER)) stmtDeleteToken.run(extra.token);
}
export function createAuthToken(userId, meta = {}) {
  const token = crypto.randomBytes(32).toString("hex");
  const now = new Date();
  const expires = new Date(now.getTime() + TOKEN_TTL_MS);
  stmtInsertToken.run(
    hashToken(token), userId, nowIso(), expires.toISOString().replace(/\.\d+Z$/, "Z"),
    String(meta.ip || "").slice(0, 64), String(meta.userAgent || "").slice(0, 200),
  );
  pruneAndCapUserTokens(userId);
  return token;
}
function touchToken(storedToken, lastUsedAt) {
  const now = nowIso();
  if (!lastUsedAt || lastUsedAt < new Date(Date.now() - 3600 * 1000).toISOString().replace(/\.\d+Z$/, "Z"))
    stmtTouchToken.run(now, storedToken);
}
export function getAuthUser(req) {
  const m = (req.headers.authorization || "").match(/^Bearer\s+(.+)$/i);
  if (!m) return null;
  const raw = m[1].trim();
  const hashed = hashToken(raw);
  let row = stmtGetTokenUser.get(hashed);
  let legacy = false;
  if (!row) { row = stmtGetTokenUser.get(raw); legacy = !!row; }
  if (!row) return null;
  if (row.expires_at && row.expires_at < nowIso()) { stmtDeleteToken.run(row.stored_token); return null; }
  if (legacy) stmtUpdateTokenHash.run(hashed, row.stored_token);
  touchToken(hashed, row.last_used_at);
  return { id: row.id, username: row.username };
}
/* Thu hồi một token trình diện (cả dạng băm mới lẫn dạng thô cũ). */
export function revokePresentedToken(req) {
  const m = (req.headers.authorization || "").match(/^Bearer\s+(.+)$/i);
  if (!m) return;
  const raw = m[1].trim();
  stmtDeleteToken.run(hashToken(raw));
  stmtDeleteToken.run(raw);
}
export function publicUser(u) { return { id: u.id, username: u.username }; }
