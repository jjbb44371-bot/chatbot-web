#!/usr/bin/env node
/**
 * clean-test-users.mjs — Dọn tài khoản thử nghiệm (tên bắt đầu bằng test/telemr/demo_/tmp_).
 *
 * An toàn mặc định: CHỈ IN danh sách, không xóa gì.
 *   node scripts/clean-test-users.mjs              xem danh sách tài khoản khớp mẫu
 *   node scripts/clean-test-users.mjs --confirm    XÓA THẬT các tài khoản đó (cả phiên chat,
 *                                                  token và dữ liệu gắn với chúng trong chatbot.db)
 *
 * Tùy chọn: --pattern <regex> đổi mẫu khớp tên (mặc định /^(test|telemr|demo_|tmp_)/i).
 *
 * Script đọc/ghi trực tiếp data/chatbot.db bằng node:sqlite (thư viện chuẩn của
 * Node >= 22, cùng cơ chế dự án dùng). Đọc SQLite khi server đang chạy là an toàn
 * để xem; khi xóa (--confirm) NÊN dừng server trước để tránh khóa ghi chồng chéo,
 * và sao lưu bằng scripts/backup-data.mjs trước đó. Không đụng vào coding.db —
 * sau khi xóa tài khoản, các phiên coding mồ côi (nếu có) sẽ tự không truy cập
 * được vì mọi truy vấn đều lọc theo user_id.
 */
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dbPath = path.join(projectRoot, "data", "chatbot.db");
if (!fs.existsSync(dbPath)) {
  console.error(`Không thấy ${dbPath}. Server chưa từng chạy (DB chưa được tạo) nên không có gì để dọn.`);
  process.exit(1);
}

const args = process.argv.slice(2);
const confirm = args.includes("--confirm");
let pattern = /^(test|telemr|demo_|tmp_)/i;
const pi = args.indexOf("--pattern");
if (pi >= 0 && args[pi + 1]) {
  try { pattern = new RegExp(args[pi + 1], "i"); }
  catch (e) { console.error(`--pattern không hợp lệ: ${e.message}`); process.exit(2); }
}
if (args.includes("--help") || args.includes("-h")) {
  console.log("clean-test-users.mjs [--pattern <regex>] [--confirm]\nMặc định chỉ in danh sách. Thêm --confirm mới xóa thật.");
  process.exit(0);
}

const db = new DatabaseSync(dbPath);
try {
  const users = db.prepare("SELECT id, username, created_at FROM users ORDER BY id").all();
  const matched = users.filter((u) => pattern.test(String(u.username || "")));
  console.log(`Tổng tài khoản: ${users.length}. Khớp mẫu /${pattern.source}/: ${matched.length}`);
  for (const u of matched) console.log(`- id=${u.id} username=${u.username} created_at=${u.created_at || ""}`);
  if (!matched.length) { console.log("Không có tài khoản nào khớp mẫu."); }
  else if (!confirm) {
    console.log("\nChế độ mặc định: chỉ xem, chưa xóa gì. Chạy lại với --confirm nếu chắc chắn muốn xóa các tài khoản trên.");
  } else {
    const delTokens = db.prepare("DELETE FROM auth_tokens WHERE user_id = ?");
    const delSessions = db.prepare("DELETE FROM sessions WHERE user_id = ?"); // messages/attachments theo khóa ngoại của dự án khi bật FK; bảng sessions tự nó được lọc theo user_id
    const delUser = db.prepare("DELETE FROM users WHERE id = ?");
    const tx = db.transaction((rows) => {
      for (const u of rows) { delTokens.run(u.id); delSessions.run(u.id); delUser.run(u.id); }
      return rows.length;
    });
    const n = tx(matched);
    console.log(`\nĐã xóa ${n} tài khoản (kèm token và phiên chat của chúng trong chatbot.db).`);
  }
} finally {
  db.close();
}
