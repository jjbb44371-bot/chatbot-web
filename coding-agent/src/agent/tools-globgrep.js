"use strict";
import fs from "node:fs";
import path from "node:path";
import picomatch from "picomatch";
import { resolveReadPath, SKIP_DIRS } from "./tools-core.js";
export function escapeRegExpChar(c) {
  return /[.+^${}()|[\]\\]/.test(c) ? "\\" + c : c;
}
/* Chuyển mẫu glob thành RegExp: dấu sao đôi khớp nhiều cấp thư mục, một dấu sao khớp trong một cấp, dấu hỏi một ký tự. */
export function globToRegExp(pattern) {
  // picomatch (như nhiều công cụ tìm file khác): hỗ trợ cả **, *, ?, [set],
  // {a,b} và extglob — mẫu glob tự viết trước đây chỉ có *, **, ?. Giữ nguyên
  // hàm chuyển đổi này cho các nơi dùng cũ (grep include).
  return picomatch.makeRe(String(pattern || ""), { dot: true });
}
export function matchGlob(relPath, pattern, dot) {
  return picomatch.isMatch(relPath, pattern, { dot: !!dot }) || picomatch.isMatch(path.basename(relPath), pattern, { dot: !!dot });
}

export function collectFiles(startAbs, includeHidden = false) {
  const out = [];
  const stack = [startAbs];
  while (stack.length && out.length < 5000) {
    const dir = stack.pop();
    let entries = [];
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { continue; }
    for (const e of entries) {
      if (SKIP_DIRS.has(e.name)) continue;
      if (!includeHidden && e.name.startsWith(".")) continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) stack.push(full);
      else if (e.isFile()) out.push(full);
    }
  }
  return out;
}

export function globTool(rootReal, args, allowExternal = false) {
  const pattern = String(args?.pattern || "");
  if (!pattern) throw new Error("Thiếu pattern để tìm file");
  const limit = Math.min(500, Math.max(1, Math.floor(Number(args?.limit) || 100)));
  const hidden = args?.hidden === true || args?.hidden === "true";
  const { abs: startAbs } = resolveReadPath(rootReal, args?.path || ".", allowExternal);
  let files;
  try { files = fs.statSync(startAbs).isDirectory() ? collectFiles(startAbs, hidden) : [startAbs]; }
  catch { files = []; }
  const matches = [];
  for (const full of files) {
    const rel = path.relative(rootReal, full);
    if (matchGlob(rel, pattern, hidden)) matches.push(rel);
    if (matches.length >= limit) break;
  }
  return matches.length ? matches.join("\n") : "Không tìm thấy file nào khớp mẫu.";
}

export function grepTool(rootReal, args, allowExternal = false) {
  const pattern = String(args?.pattern || "");
  if (!pattern) throw new Error("Thiếu pattern để tìm kiếm");
  const literal = args?.literal === true || args?.literal === "true";
  const caseSensitive = args?.caseSensitive === true || args?.caseSensitive === "true";
  const limit = Math.min(500, Math.max(1, Math.floor(Number(args?.limit) || 100)));
  let re;
  try { re = new RegExp(literal ? pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") : pattern, caseSensitive ? "" : "i"); }
  catch (e) { throw new Error(`Regex không hợp lệ: ${e.message}`); }
  const include = args?.include ? String(args.include) : null;
  const { abs: startAbs } = resolveReadPath(rootReal, args?.path || ".", allowExternal);
  let files;
  try { files = fs.statSync(startAbs).isDirectory() ? collectFiles(startAbs) : [startAbs]; }
  catch { files = []; }
  const results = [];
  for (const full of files) {
    if (results.length >= limit) break;
    const rel = path.relative(rootReal, full);
    if (include && !matchGlob(rel, include, true)) continue;
    let stat;
    try { stat = fs.statSync(full); } catch { continue; }
    if (stat.size > 512 * 1024) continue;
    let content;
    try { content = fs.readFileSync(full, "utf8"); } catch { continue; }
    if (content.includes("\0")) continue; // bỏ file nhị phân
    const lines = content.split("\n");
    for (let i = 0; i < lines.length && results.length < limit; i++)
      if (re.test(lines[i])) results.push(`${rel}:${i + 1}: ${lines[i].trim().slice(0, 200)}`);
  }
  return results.length ? results.join("\n") : "Không tìm thấy kết quả phù hợp.";
}
