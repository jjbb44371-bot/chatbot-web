import crypto from "node:crypto";
import { stmtCreateUser, stmtGetUserByName, stmtGetUserById, stmtInsertToken, stmtGetTokenUser, stmtDeleteToken } from "./db.js";
import { nowIso } from "./http-util.js";
export { stmtCreateUser, stmtGetUserByName, stmtGetUserById };
/* ================= Xác thực (đăng ký / đăng nhập) =================
   Quy tắc hợp lệ áp dụng ĐỒNG THỜI ở máy chủ (nguồn sự thật) và trình duyệt:
   gọi API trực tiếp cũng không bỏ qua được. */
export const USERNAME_RE = /^[A-Za-z0-9_.-]{3,32}$/;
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
export function createAuthToken(userId) {
  const token = crypto.randomBytes(32).toString("hex");
  const now = new Date();
  const expires = new Date(now.getTime() + 30 * 24 * 3600 * 1000);
  stmtInsertToken.run(token, userId, nowIso(), expires.toISOString().replace(/\.\d+Z$/, "Z"));
  return token;
}
export function getAuthUser(req) {
  const m = (req.headers.authorization || "").match(/^Bearer\s+(.+)$/i);
  if (!m) return null;
  const row = stmtGetTokenUser.get(m[1].trim());
  if (!row) return null;
  if (row.expires_at && row.expires_at < nowIso()) { stmtDeleteToken.run(m[1].trim()); return null; }
  return { id: row.id, username: row.username };
}
export function publicUser(u) { return { id: u.id, username: u.username }; }
