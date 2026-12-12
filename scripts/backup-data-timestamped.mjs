#!/usr/bin/env node
/**
 * backup-data-timestamped.mjs — Sao lưu thư mục data vào bản sao có timestamp, không nén.
 *
 * Cách dùng:
 *   node scripts/backup-data-timestamped.mjs [thư-mục-đích] [--source <thư-mục>] [--include-coding] [--force]
 *
 * Tham số:
 *   [thư-mục-đích]  thư mục đích của bản sao. Mặc định: <gốc dự án>/backups/data-<mốc-thời-gian>.
 *                   Nếu đích đã tồn tại và không rỗng, script từ chối trừ khi có --force.
 *   --source <path> thư mục nguồn (mặc định: <gốc dự án>/data).
 *   --include-coding kèm theo coding-agent/data (coding.db + memory) vào cùng bản sao.
 *   --force         cho phép ghi vào đích đã có dữ liệu.
 *   --help, -h      hiện hướng dẫn này.
 *
 * Ghi chú:
 *   - Không nén: chép nguyên cấu trúc để khôi phục là chép ngược lại.
 *   - Bỏ qua file nhật ký SQLite -wal/-shm (sao chép lúc đang chạy dễ lệch);
 *     nên dừng server trước khi sao lưu file .db chính.
 *   - Không sao chép .env; bản sao chứa dữ liệu tài khoản, không commit lên git.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const argv = process.argv.slice(2);
if (argv.includes("--help") || argv.includes("-h")) {
  console.log("backup-data-timestamped.mjs [đích] [--source <path>] [--include-coding] [--force]");
  process.exit(0);
}

let dest = null;
let source = null;
let includeCoding = false;
let force = false;
for (let i = 0; i < argv.length; i++) {
  const arg = argv[i];
  if (arg === "--include-coding") includeCoding = true;
  else if (arg === "--force") force = true;
  else if (arg === "--source") source = argv[++i];
  else if (arg.startsWith("--source=")) source = arg.slice("--source=".length);
  else if (!arg.startsWith("-") && !dest) dest = arg;
  else {
    console.error(`Tham số không nhận dạng được: ${arg}`);
    process.exit(2);
  }
}

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const stamp = new Date().toISOString().replace(/[:.]/g, "-").replace("T", "_").slice(0, 19);
const srcMain = source ? path.resolve(source) : path.join(projectRoot, "data");
const destPath = dest ? path.resolve(dest) : path.join(projectRoot, "backups", `data-${stamp}`);

if (fs.existsSync(destPath) && fs.readdirSync(destPath).length > 0 && !force) {
  console.error(`Thư mục đích đã có dữ liệu: ${destPath}. Dùng --force nếu chắc chắn muốn ghi đè thêm vào đó.`);
  process.exit(1);
}

function isSkippedWal(name) {
  return name.endsWith(".db-wal") || name.endsWith(".db-shm") || name.endsWith("-wal") || name.endsWith("-shm");
}
function countFiles(dir) {
  let n = 0;
  const stack = [dir];
  while (stack.length) {
    const current = stack.pop();
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) stack.push(full);
      else if (entry.isFile()) n++;
    }
  }
  return n;
}
function copyOne(src, dst, label) {
  if (!fs.existsSync(src)) {
    console.log(`Bỏ qua ${label} (không tồn tại): ${src}`);
    return 0;
  }
  fs.cpSync(src, dst, {
    recursive: true,
    filter: (s) => !isSkippedWal(path.basename(s)),
  });
  const n = countFiles(dst);
  console.log(`Đã chép ${label}: ${n} file -> ${dst}`);
  return n;
}

let total = 0;
total += copyOne(srcMain, path.join(destPath, "data"), "data");
if (includeCoding) {
  total += copyOne(path.join(projectRoot, "coding-agent", "data"), path.join(destPath, "coding-agent-data"), "coding-agent/data");
}
console.log(`Hoàn tất: ${total} file. Bản sao tại: ${destPath}`);
console.log("Lưu ý: nên dừng server trước khi sao lưu .db; bản sao chứa dữ liệu tài khoản — giữ an toàn, không commit.");
