#!/usr/bin/env node
/**
 * recent-coding-sessions.mjs — Liệt kê phiên coding gần đây từ DB bằng node:sqlite chỉ-đọc.
 *
 * Cách dùng:
 *   node scripts/recent-coding-sessions.mjs [--limit <n>] [--db <đường-dẫn-coding.db>]
 *
 * Tham số:
 *   --limit <n>   số phiên tối đa in ra (mặc định 10, tối thiểu 1)
 *   --db <path>   đường dẫn DB (mặc định: <gốc dự án>/coding-agent/data/coding.db,
 *                 hoặc biến môi trường CODING_DB nếu có)
 *   --help, -h    hiện hướng dẫn này
 *
 * Mỗi dòng gồm: thời điểm cập nhật, id rút gọn, tiêu đề, người dùng, profile/mode/model
 * và tổng số sự kiện (events) của phiên. Script mở DB readOnly, không ghi gì cả.
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const argv = process.argv.slice(2);
if (argv.includes("--help") || argv.includes("-h")) {
  console.log("recent-coding-sessions.mjs [--limit <n>] [--db <coding.db>]");
  process.exit(0);
}

let limit = 10;
let dbArg = null;
for (let i = 0; i < argv.length; i++) {
  const arg = argv[i];
  if (arg === "--limit") limit = Number(argv[++i]);
  else if (arg.startsWith("--limit=")) limit = Number(arg.slice("--limit=".length));
  else if (arg === "--db") dbArg = argv[++i];
  else if (arg.startsWith("--db=")) dbArg = arg.slice("--db=".length);
  else {
    console.error(`Tham số không nhận dạng được: ${arg}`);
    process.exit(2);
  }
}
if (!Number.isInteger(limit) || limit < 1) {
  console.error("--limit phải là số nguyên dương.");
  process.exit(2);
}

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dbPath = dbArg
  ? path.resolve(dbArg)
  : process.env.CODING_DB || path.join(projectRoot, "coding-agent", "data", "coding.db");

if (!fs.existsSync(dbPath)) {
  console.error(`Không tìm thấy DB: ${dbPath}`);
  process.exit(1);
}

const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite");
const db = new DatabaseSync(dbPath, { readOnly: true });
try {
  const rows = db.prepare(`
    SELECT s.id, s.title, s.username, s.profile, s.mode, s.model, s.updated_at,
           (SELECT COUNT(*) FROM events e WHERE e.session_id = s.id) AS event_count
    FROM sessions s
    ORDER BY s.updated_at DESC, s.created_at DESC
    LIMIT ?
  `).all(limit);

  console.log(`DB: ${dbPath} (chỉ-đọc)`);
  console.log(`Phiên gần đây (tối đa ${limit}):`);
  if (!rows.length) console.log("  (chưa có phiên nào)");
  for (const row of rows) {
    const title = String(row.title || "(không tiêu đề)").replace(/\s+/g, " ").slice(0, 60);
    console.log(
      `- ${row.updated_at} | ${String(row.id).slice(0, 8)}… | ${title}` +
      ` | ${row.username || "?"} | ${row.profile || "?"}/${row.mode || "?"} | ${row.model || "?"}` +
      ` | ${row.event_count} sự kiện`,
    );
  }
} catch (err) {
  console.error(`Đọc DB thất bại: ${err.message}`);
  process.exitCode = 1;
} finally {
  db.close();
}
