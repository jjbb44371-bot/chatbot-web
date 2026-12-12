#!/usr/bin/env node
/**
 * backup-data.mjs — Sao chép dữ liệu runtime ra một thư mục đích.
 *
 * Cách dùng:
 *   node scripts/backup-data.mjs [thư-mục-đích]
 * Mặc định đích: ./backups/chatbot-web-<mốc-thời-gian> trong thư mục hiện tại.
 *
 * Sao chép: data/ (chatbot.db + uploads) và coding-agent/data/ (coding.db),
 * giữ nguyên cấu trúc tương đối. Thư mục không tồn tại sẽ được bỏ qua kèm
 * thông báo. KHÔNG sao chép .env (bí mật không đi theo bản sao thường lệ) —
 * nếu cần chuyển máy, chép .env riêng bằng kênh an toàn khác.
 * Dừng server trước khi sao chép để SQLite không đang ghi dở dang.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const stamp = new Date().toISOString().replace(/[:.]/g, "-").replace("T", "_").slice(0, 19);
const destArg = process.argv[2];
if (destArg === "--help" || destArg === "-h") {
  console.log("backup-data.mjs [thư-mục-đích] — mặc định ./backups/chatbot-web-<mốc-thời-gian>");
  process.exit(0);
}
const dest = destArg ? path.resolve(destArg) : path.join(projectRoot, "backups", `chatbot-web-${stamp}`);

function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  let files = 0;
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dst, entry.name);
    if (entry.isDirectory()) files += copyDir(s, d);
    else if (entry.isFile()) { fs.copyFileSync(s, d); files++; }
  }
  return files;
}

const sources = [
  { from: path.join(projectRoot, "data"), to: path.join(dest, "data") },
  { from: path.join(projectRoot, "coding-agent", "data"), to: path.join(dest, "coding-agent", "data") },
];
let total = 0;
for (const s of sources) {
  if (!fs.existsSync(s.from)) { console.log(`Bỏ qua (không tồn tại): ${path.relative(projectRoot, s.from)}`); continue; }
  const n = copyDir(s.from, s.to);
  total += n;
  console.log(`Đã chép ${n} file: ${path.relative(projectRoot, s.from)} → ${s.to}`);
}
console.log(`Hoàn tất: ${total} file. Thư mục đích: ${dest}`);
console.log("Lưu ý: bản sao chứa dữ liệu tài khoản — giữ ở nơi an toàn, không commit lên git.");
