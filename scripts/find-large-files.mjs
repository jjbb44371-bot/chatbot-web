#!/usr/bin/env node
/**
 * find-large-files.mjs — Tìm các file lớn trong dự án để rà soát dung lượng repo.
 *
 * Cách dùng:
 *   node scripts/find-large-files.mjs [thư-mục-gốc] [--min-kb <n>] [--top <n>]
 *
 * Tham số:
 *   [thư-mục-gốc]  thư mục bắt đầu quét (mặc định: gốc dự án chatbot-web)
 *   --min-kb <n>   chỉ hiện file từ ngưỡng này trở lên, tính bằng KiB (mặc định 1024 = 1 MiB)
 *   --top <n>      số file tối đa trong danh sách kết quả (mặc định 20)
 *   --help, -h     hiện hướng dẫn này
 *
 * Mặc định bỏ qua node_modules, .git và data để danh sách tập trung vào mã nguồn.
 * Sắp xếp giảm dần theo kích thước; mã thoát 0 nếu quét xong.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const argv = process.argv.slice(2);
if (argv.includes("--help") || argv.includes("-h")) {
  console.log("find-large-files.mjs [thư-mục-gốc] [--min-kb 1024] [--top 20]");
  process.exit(0);
}

let minKb = 1024;
let top = 20;
const positional = [];
for (let i = 0; i < argv.length; i++) {
  const arg = argv[i];
  if (arg === "--min-kb") minKb = Number(argv[++i]);
  else if (arg.startsWith("--min-kb=")) minKb = Number(arg.slice("--min-kb=".length));
  else if (arg === "--top") top = Number(argv[++i]);
  else if (arg.startsWith("--top=")) top = Number(arg.slice("--top=".length));
  else if (!arg.startsWith("-")) positional.push(arg);
  else {
    console.error(`Tham số không nhận dạng được: ${arg}`);
    process.exit(2);
  }
}
if (!Number.isFinite(minKb) || minKb < 0 || !Number.isInteger(top) || top < 1) {
  console.error("--min-kb phải >= 0 và --top phải là số nguyên dương.");
  process.exit(2);
}

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const root = positional[0] ? path.resolve(positional[0]) : projectRoot;
if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
  console.error(`Thư mục gốc không tồn tại: ${root}`);
  process.exit(1);
}

const SKIP = new Set(["node_modules", ".git", "data"]);
const threshold = minKb * 1024;
const found = [];
const stack = [root];
while (stack.length) {
  const dir = stack.pop();
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    continue;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP.has(entry.name)) stack.push(full);
    } else if (entry.isFile()) {
      const size = fs.statSync(full).size;
      if (size >= threshold) found.push({ file: full, size });
    }
  }
}
found.sort((a, b) => b.size - a.size);

function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
}

console.log(`Gốc quét: ${root} (bỏ node_modules/.git/data), ngưỡng >= ${minKb} KiB`);
if (!found.length) {
  console.log("Không có file nào đạt ngưỡng.");
} else {
  console.log(`Tìm thấy ${found.length} file; hiển thị ${Math.min(top, found.length)} file lớn nhất:`);
  for (const item of found.slice(0, top)) {
    console.log(`- ${formatSize(item.size)}  ${path.relative(projectRoot, item.file)}`);
  }
}
