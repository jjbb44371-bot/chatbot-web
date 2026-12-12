#!/usr/bin/env node
/**
 * check-file-count.mjs — Đếm nhanh file/thư mục của dự án theo chuẩn loại trừ.
 *
 * Cách dùng:
 *   node scripts/check-file-count.mjs [thư-mục-gốc]
 * Mặc định gốc là thư mục cha của scripts/ (gốc dự án chatbot-web).
 *
 * Loại trừ ở mọi cấp: node_modules, .git, data — giống tinh thần SKIP_DIRS
 * trong coding-agent (bỏ thư mục nặng/dữ liệu runtime khỏi quét). In tổng file,
 * tổng thư mục và đếm theo phần mở rộng phổ biến để đối chiếu nhanh khi rà soát repo.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SKIP = new Set(["node_modules", ".git", "data"]);
const rootArg = process.argv[2];
if (rootArg === "--help" || rootArg === "-h") {
  console.log("check-file-count.mjs [thư-mục-gốc] — loại trừ node_modules/.git/data ở mọi cấp.");
  process.exit(0);
}
const root = rootArg
  ? path.resolve(rootArg)
  : path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
  console.error(`Thư mục gốc không tồn tại: ${root}`);
  process.exit(1);
}

let files = 0;
let dirs = 0;
const byExt = new Map();
function walk(dir) {
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of entries) {
    if (SKIP.has(e.name)) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) { dirs++; walk(full); }
    else if (e.isFile()) {
      files++;
      const ext = path.extname(e.name).toLowerCase();
      const key = ext === "" ? "(không đuôi)" : ext;
      byExt.set(key, (byExt.get(key) || 0) + 1);
    }
  }
}
walk(root);
console.log(`Gốc quét: ${root}`);
console.log(`Tổng thư mục (đã loại trừ node_modules/.git/data): ${dirs}`);
console.log(`Tổng file: ${files}`);
console.log("Theo phần mở rộng (giảm dần):");
for (const [ext, n] of [...byExt.entries()].sort((a, b) => b[1] - a[1])) {
  console.log(`  ${ext}: ${n}`);
}
