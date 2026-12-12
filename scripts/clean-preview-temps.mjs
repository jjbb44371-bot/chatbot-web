#!/usr/bin/env node
/**
 * clean-preview-temps.mjs — Dọn các file tạm preview-*.mjs trong workspace mẫu.
 *
 * Cách dùng:
 *   node scripts/clean-preview-temps.mjs [--dry-run] [--dir <thư-mục>] [--pattern <mẫu>]
 *
 * Tham số:
 *   --dir <path>       thư mục quét (mặc định: coding-agent/workspace/sample-app của dự án)
 *   --pattern <mẫu>    mẫu tên file có ký tự đại diện * (mặc định: preview-*.mjs)
 *   --dry-run          chỉ liệt kê file sẽ xoá, không xoá thật
 *   --help, -h         hiện hướng dẫn này
 *
 * An toàn: thư mục đích phải nằm trong dự án và không được là gốc dự án;
 * chỉ xoá file thường khớp mẫu, bỏ qua node_modules/.git/data khi đi đệ quy.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const argv = process.argv.slice(2);
if (argv.includes("--help") || argv.includes("-h")) {
  console.log("clean-preview-temps.mjs [--dry-run] [--dir <thư-mục>] [--pattern preview-*.mjs]");
  process.exit(0);
}

let dryRun = false;
let dirArg = null;
let pattern = "preview-*.mjs";
for (let i = 0; i < argv.length; i++) {
  const arg = argv[i];
  if (arg === "--dry-run") dryRun = true;
  else if (arg === "--dir") dirArg = argv[++i];
  else if (arg.startsWith("--dir=")) dirArg = arg.slice("--dir=".length);
  else if (arg === "--pattern") pattern = argv[++i] ?? pattern;
  else if (arg.startsWith("--pattern=")) pattern = arg.slice("--pattern=".length);
  else {
    console.error(`Tham số không nhận dạng được: ${arg}`);
    process.exit(2);
  }
}

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const target = dirArg
  ? path.resolve(dirArg)
  : path.join(projectRoot, "coding-agent", "workspace", "sample-app");

if (!fs.existsSync(target) || !fs.statSync(target).isDirectory()) {
  console.error(`Thư mục đích không tồn tại: ${target}`);
  process.exit(1);
}
const relToProject = path.relative(projectRoot, target);
if (!relToProject || relToProject.startsWith("..")) {
  console.error("Từ chối chạy: thư mục đích phải nằm trong dự án và không được là gốc dự án.");
  process.exit(2);
}

function globToRegExp(glob) {
  const escaped = glob.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".");
  return new RegExp(`^${escaped}$`);
}
const matcher = globToRegExp(pattern);
const SKIP = new Set(["node_modules", ".git", "data"]);

const matches = [];
const stack = [target];
while (stack.length) {
  const dir = stack.pop();
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP.has(entry.name)) stack.push(full);
    } else if (entry.isFile() && matcher.test(entry.name)) {
      matches.push(full);
    }
  }
}
matches.sort();

console.log(`Thư mục quét: ${target}`);
console.log(`Mẫu: ${pattern}${dryRun ? " (dry-run: chưa xoá gì)" : ""}`);
if (!matches.length) {
  console.log("Không có file tạm nào khớp mẫu.");
  process.exit(0);
}
for (const file of matches) {
  if (dryRun) {
    console.log(`SẼ XOÁ ${path.relative(projectRoot, file)}`);
  } else {
    fs.rmSync(file, { force: true });
    console.log(`Đã xoá ${path.relative(projectRoot, file)}`);
  }
}
console.log(`Hoàn tất: ${matches.length} file${dryRun ? " (dry-run)" : " đã xoá"}.`);
