#!/usr/bin/env node
/**
 * list-models.mjs — Liệt kê model đã kiểm chứng qua GET /api/coding/models.
 *
 * Cách dùng:
 *   CHATBOT_TOKEN=... node scripts/list-models.mjs
 * Biến môi trường:
 *   CHATBOT_BASE_URL  gốc máy chủ, mặc định http://127.0.0.1:8080
 *   CHATBOT_TOKEN     bearer token bắt buộc (route chỉ dành cho tài khoản đã đăng nhập)
 *                     — không truyền qua đối số để tránh lộ trong lịch sử shell.
 *
 * Đầu ra: mỗi dòng '<provider>/<model>' của danh sách đã probe. Server chỉ
 * liệt kê model gọi được thật, nên danh sách này ngắn hơn catalog công khai.
 */

function usageAndExit(msg) {
  if (msg) console.error(msg);
  console.error(`Cách dùng:
  node scripts/<ten-script>.mjs [tuỳ chọn]
Biến môi trường:
  CHATBOT_BASE_URL  gốc máy chủ, mặc định http://127.0.0.1:8080
  CHATBOT_TOKEN     bearer token đăng nhập (lấy ở trình duyệt sau khi đăng nhập) — script cần xác thực sẽ báo rõ nếu thiếu`);
  process.exit(2);
}
function baseUrl() {
  return String(process.env.CHATBOT_BASE_URL || "http://127.0.0.1:8080").replace(/\/+$/, "");
}
function requireToken() {
  const t = String(process.env.CHATBOT_TOKEN || process.env.CODING_TOKEN || "").trim();
  if (!t) usageAndExit("Thiếu CHATBOT_TOKEN trong môi trường (bearer token của tài khoản đã đăng nhập). Không gửi token qua đối số dòng lệnh để tránh lộ trong lịch sử shell.");
  return t;
}

const token = requireToken();
if (process.argv.includes("--help") || process.argv.includes("-h")) usageAndExit("list-models.mjs: in danh sách model đã kiểm chứng của máy chủ.");
const url = `${baseUrl()}/api/coding/models`;
const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15000) });
const text = await res.text();
if (res.status === 401) {
  console.error("401: token chưa hợp lệ hoặc đã hết hạn. Đăng nhập lại ở trình duyệt rồi lấy token mới.");
  process.exit(1);
}
if (!res.ok) {
  console.error(`HTTP ${res.status}: ${text.slice(0, 500)}`);
  process.exit(1);
}
const json = JSON.parse(text);
const ids = (json.data || []).map((m) => m.id).filter(Boolean);
console.log(`Tổng số model đã kiểm chứng: ${ids.length}`);
for (const id of ids) console.log(id);
