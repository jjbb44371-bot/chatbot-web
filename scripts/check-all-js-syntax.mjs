#!/usr/bin/env node
/**
 * check-all-js-syntax.mjs — Kiểm tra cú pháp từng file .js/.mjs trong dự án bằng `node --check`.
 *
 * Cách dùng:
 *   node scripts/check-all-js-syntax.mjs [thư-mục-gốc] [--include-data]
 * Mặc định gốc là thư mục cha của scripts/ (gốc dự án chatbot-web).
 *
 * Tham số:
 *   [thư-mục-gốc]   thư mục bắt đầu quét
 *   --include-data  quét cả data/ (mặc định bỏ qua node_modules, .git, data)
 *   --help, -h      hiện hướng dẫn này
 *
 * Đầu ra: tổng số file, số đạt/lỗi; mỗi file lỗi kèm thông điệp đầu của node --check.
 * Mã thoát: 0 nếu mọi file đạt, 1 nếu có file lỗi, 2 nếu tham số sai.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const argv = process.argv.slice(2);
if (argv.includes("--help") || argv.includes("-h")) {
  console.log("check-all-js-syntax.mjs [thư-mục-gốc] [--include-data] — node --check mọi .js/.mjs.");
  process.exit(0);
}
const includeData = argv.includes("--include-data");
const positional = argv.filter((a) => !a.startsWith("-"));
const root = positional[0]
  ? path.resolve(positional[0])
  : path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
  console.error(`Thư mục gốc không tồn tại: ${root}`);
  process.exit(2);
}

const skip = new Set(["node_modules", ".git"]);
if (!includeData) skip.add("data");

const files = [];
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
      if (!skip.has(entry.name)) stack.push(full);
    } else if (entry.isFile() && (entry.name.endsWith(".js") || entry.name.endsWith(".mjs"))) {
      files.push(full);
    }
  }
}
files.sort();

const failures = [];
for (const file of files) {
  const result = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" });
  if (result.status !== 0) {
    const firstLines = String(result.stderr || result.stdout || "lỗi không rõ")
      .split(/\r?\n/).slice(0, 3).join(" | ");
    failures.push({ file, detail: firstLines });
  }
}

console.log(`Gốc quét: ${root}${includeData ? "" : " (bỏ qua node_modules/.git/data)"}`);
console.log(`Tổng file .js/.mjs: ${files.length} | Đạt: ${files.length - failures.length} | Lỗi: ${failures.length}`);
for (const f of failures) {
  console.log(`LỖI ${path.relative(root, f.file)}: ${f.detail}`);
}
process.exit(failures.length ? 1 : 0);
