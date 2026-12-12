"use strict";
import fs from "node:fs";
import path from "node:path";
export const IMAGE_MIME = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif" };

export const SKIP_DIRS = new Set(["node_modules", ".git", "data", "dist", "build", ".next"]);
export const MAX_OUTPUT_CHARS = 12000;

export function resolveInWorkspace(rootReal, relPath) {
  const rel = String(relPath ?? ".");
  const abs = path.resolve(rootReal, rel);
  // Chặn thoát bằng ../ hoặc đường dẫn tuyệt đối ra ngoài
  if (abs !== rootReal && !abs.startsWith(rootReal + path.sep))
    throw new Error(`Đường dẫn nằm ngoài workspace: ${rel}`);
  // Chặn symlink thoát: kiểm tra realpath của phần tử tồn tại gần nhất
  let existing = abs;
  while (!fs.existsSync(existing)) {
    const parent = path.dirname(existing);
    if (parent === existing) break;
    existing = parent;
  }
  const realExisting = fs.realpathSync(existing);
  const rest = path.relative(existing, abs);
  const realTarget = rest ? path.join(realExisting, rest) : realExisting;
  if (realTarget !== rootReal && !realTarget.startsWith(rootReal + path.sep))
    throw new Error(`Đường dẫn (qua symlink) nằm ngoài workspace: ${rel}`);
  return { abs: realTarget, rel: path.relative(rootReal, realTarget) || "." };
}

/* Đường dẫn cho các công cụ ĐỌC: trong workspace đi qua jail như cũ;
   ra ngoài workspace chỉ khi đã được duyệt (allowExternal) — sửa file không bao giờ dùng đường này. */
export function resolveReadPath(rootReal, relPath, allowExternal = false) {
  if (!allowExternal) return resolveInWorkspace(rootReal, relPath);
  const abs = path.resolve(rootReal, String(relPath ?? "."));
  return { abs, rel: path.relative(rootReal, abs) || "." };
}

export function listDir(rootReal, relPath = ".", allowExternal = false) {
  const { abs, rel } = resolveReadPath(rootReal, relPath, allowExternal);
  const stat = fs.statSync(abs);
  if (!stat.isDirectory()) throw new Error(`Không phải thư mục: ${rel}`);
  const entries = fs.readdirSync(abs, { withFileTypes: true })
    .filter((e) => !SKIP_DIRS.has(e.name))
    .sort((a, b) => (a.isDirectory() === b.isDirectory() ? a.name.localeCompare(b.name) : a.isDirectory() ? -1 : 1));
  const shown = entries.slice(0, 300).map((e) => e.isDirectory() ? `${e.name}/` : e.name);
  return `${rel}/  (${shown.length}${entries.length > shown.length ? `/${entries.length}` : ""} mục)\n` + shown.join("\n");
}

export function readFile(rootReal, relPath, startLine, endLine, allowExternal = false) {
  const { abs, rel } = resolveReadPath(rootReal, relPath, allowExternal);
  const stat = fs.statSync(abs);
  if (!stat.isFile()) throw new Error(`Không phải file: ${rel}`);
  if (stat.size > 2 * 1024 * 1024) throw new Error(`File quá lớn (${stat.size} bytes): ${rel}`);
  const lines = fs.readFileSync(abs, "utf8").split("\n");
  const start = Math.max(1, Math.floor(Number(startLine) || 1));
  const end = Math.min(lines.length, Math.floor(Number(endLine) || start + 1999));
  const slice = lines.slice(start - 1, end);
  return (`${rel} (dòng ${start}-${end}/${lines.length})\n` +
    slice.map((line, i) => `${start + i}: ${line}`).join("\n")).slice(0, MAX_OUTPUT_CHARS);
}
