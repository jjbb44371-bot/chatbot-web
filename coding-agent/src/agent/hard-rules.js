"use strict";
import path from "node:path";
export const HARD_DENY_COMMANDS = [
  { re: /\brm\s+(-[^\s]*r[^\s]*f|-[^\s]*f[^\s]*r|--recursive)[^\n]*\s(\/|\/\*|~|\$HOME)(\s|$)/i, reason: "Lệnh xoá toàn bộ hệ thống/thư mục gốc" },
  { re: /\brm\s+(-[^\s]*r[^\s]*f|-[^\s]*f[^\s]*r|--recursive)[^\n]*\s+\/(etc|usr|bin|sbin|var|boot)(\/|$)/i, reason: "Lệnh xoá thư mục hệ thống" },
  { re: /\b(sudo|su|doas)\b/i, reason: "Lệnh yêu cầu quyền quản trị hệ thống" },
  { re: /\bchmod\s+(-R\s+)?777\b/i, reason: "Mở quyền ghi cho mọi người dùng" },
  { re: /\b(curl|wget)\b[^|]*\|\s*(sh|bash|zsh)\b/i, reason: "Tải script về chạy trực tiếp" },
  { re: /\bdd\b[^;]*\bof=/i, reason: "Ghi thô xuống thiết bị (dd)" },
  { re: /\b(mkfs|shutdown|reboot|halt|poweroff|init\s+0)\b/i, reason: "Thao tác phá huỷ hệ thống" },
  { re: />\s*\/(etc|usr|bin|sbin|var|boot)\//i, reason: "Ghi thẳng vào thư mục hệ thống" },
  { re: /:\s*\(\s*\)\s*\{/, reason: "Mẫu fork bomb" },
];

export const ALLOW_COMMAND_PREFIXES = [
  "npm test", "npm run check", "npm run build", "npm run lint",
  "node --check", "node --test", "git status", "git diff", "git log", "git show",
  "ls", "pwd", "cat",
];

/* Lệnh xoá/phá huỷ trong workspace (kiểu OpenCode: qua shell nhưng bị cổng quyền soi):
   không chặn cứng như lệnh phá huỷ hệ thống — ở chế độ hỏi/auto sẽ hiện thẻ duyệt,
   chỉ chế độ chấp nhận tất cả mới chạy luôn. */
export const DESTRUCTIVE_COMMANDS = [
  { re: /\brm\b/i, reason: "Lệnh xoá file/thư mục — cần bạn duyệt" },
  { re: /\bfind\b[^;|]*-delete\b/i, reason: "Lệnh xoá hàng loạt bằng find — cần bạn duyệt" },
  { re: /\bshred\b/i, reason: "Lệnh huỷ file không khôi phục được — cần bạn duyệt" },
];

export function isSecretPath(relPath) {
  const parts = String(relPath || "").split(/[\\/]+/).filter(Boolean);
  const base = parts[parts.length - 1] || "";
  if (base === ".env.example") return false;
  if (/^\.env($|\.)/.test(base)) return true;
  if (["id_rsa", "id_ed25519", "credentials.json"].includes(base)) return true;
  return parts.some((p) => /^secrets?$/i.test(p));
}

export function commandText(args) {
  const cmd = String(args?.command || "").trim();
  const extra = Array.isArray(args?.args) ? args.args.join(" ") : "";
  return `${cmd} ${extra}`.trim();
}

export function commandHardDeny(cmdText) {
  for (const rule of HARD_DENY_COMMANDS)
    if (rule.re.test(cmdText)) return rule.reason;
  return null;
}

/* Chặn lệnh shell chạm ra ngoài workspace qua token đường dẫn tuyệt đối hoặc ../ —
   ở chế độ hỏi/auto sẽ chuyển thành HỎI DUYỆT (xem evaluatePermission), không từ chối thẳng. */
export function commandPathOutsideWorkspace(cmdText, workspaceRoot) {
  if (!workspaceRoot) return null;
  for (const rawTok of String(cmdText || "").split(/\s+/).filter(Boolean)) {
    const tok = rawTok.replace(/^["']|["']$/g, "");
    if (!tok.includes("/") || tok.includes("://")) continue;
    const isAbs = tok.startsWith("/");
    const hasTraversal = tok.split("/").includes("..");
    if (!isAbs && !hasTraversal) continue;
    const abs = path.resolve(workspaceRoot, tok);
    if (abs !== workspaceRoot && !abs.startsWith(workspaceRoot + path.sep)) return tok;
  }
  return null;
}

export function isPathOutsideWorkspace(p, workspaceRoot) {
  if (!workspaceRoot) return false;
  const abs = path.resolve(workspaceRoot, String(p || "."));
  return abs !== workspaceRoot && !abs.startsWith(workspaceRoot + path.sep);
}

/* Đọc ra ngoài workspace: HỎI DUYỆT ở chế độ hỏi/auto, đọc luôn ở chế độ accept.
   Trả về quyết định ask, hoặc null nếu được đọc luôn/không phải đường ngoài. */
export function externalReadDecision(targetPath, ctx) {
  if (!isPathOutsideWorkspace(targetPath, ctx.workspaceRoot)) return null;
  if (ctx.mode === "accept") return null;
  return { effect: "ask", reason: "Đọc đường dẫn ngoài workspace — cần bạn duyệt", resource: String(targetPath || "") };
}
