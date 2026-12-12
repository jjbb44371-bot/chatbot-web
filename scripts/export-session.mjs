#!/usr/bin/env node
/**
 * export-session.mjs — Xuất transcript một phiên coding thành file Markdown.
 *
 * Cách dùng:
 *   CHATBOT_TOKEN=... node scripts/export-session.mjs <sessionId> [file-đầu-ra.md]
 * Biến môi trường:
 *   CHATBOT_BASE_URL  gốc máy chủ, mặc định http://127.0.0.1:8080
 *   CHATBOT_TOKEN     bearer token bắt buộc của chủ sở hữu phiên.
 *
 * Lấy <sessionId> từ trang Code (danh sách phiên) hoặc GET /api/coding/sessions.
 * Không truyền sessionId thì in cách dùng. Mặc định ghi ra ./coding-session-<id>.md
 * trong thư mục hiện tại; truyền "-" làm tên đầu ra để in thẳng ra stdout.
 */
import fs from "node:fs";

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

const sessionId = process.argv[2];
if (!sessionId || sessionId === "--help" || sessionId === "-h") {
  usageAndExit("export-session.mjs cần <sessionId>.");
}
const outPath = process.argv[3] || `coding-session-${sessionId}.md`;
const token = requireToken();
const url = `${baseUrl()}/api/coding/sessions/${encodeURIComponent(sessionId)}`;
const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15000) });
if (res.status === 401) { console.error("401: token chưa hợp lệ. Đăng nhập lại rồi thử."); process.exit(1); }
if (res.status === 404) { console.error("Không tìm thấy phiên của tài khoản hiện tại (id sai hoặc không phải chủ sở hữu)."); process.exit(1); }
if (!res.ok) { console.error(`HTTP ${res.status}: xuất phiên thất bại.`); process.exit(1); }

const data = await res.json().catch(() => ({}));
const lines = [
  `# ${data.session?.title || "Phiên làm việc"}`,
  "",
  `Session: ${sessionId}`,
  `Workspace: ${data.session?.workspace || ""}`,
  `Model: ${data.session?.model || ""}`,
  `Profile/mode: ${data.session?.profile || ""}/${data.session?.mode || ""}`,
  "",
];
for (const ev of data.events || []) {
  if (ev.kind === "text") {
    lines.push(ev.role === "user" ? `## Bạn\n${ev.content || ""}` : `## AI\n${ev.content || ""}`, "");
  } else if (ev.kind === "tool") {
    lines.push(`- Công cụ ${ev.payload?.toolName || ""}: ${ev.payload?.status || ""} ${ev.payload?.argsSummary || ""}`);
  } else if (ev.kind === "context_summary" || ev.kind === "context_marker") {
    lines.push(`- ${ev.kind}: ${(ev.payload?.summary || ev.payload?.kind || "").toString().slice(0, 1000)}`);
  }
}
const output = lines.join("\n") + "\n";
if (outPath === "-") {
  process.stdout.write(output);
} else {
  fs.writeFileSync(outPath, output, "utf8");
  console.log(`Đã xuất ${data.events?.length || 0} sự kiện của phiên ${sessionId} → ${outPath}`);
}
