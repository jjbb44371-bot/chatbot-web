#!/usr/bin/env node
/**
 * health-check.mjs — Kiểm tra sức khỏe máy chủ chatbot qua GET /api/health.
 *
 * Cách dùng:
 *   node scripts/health-check.mjs
 * Biến môi trường:
 *   CHATBOT_BASE_URL  gốc máy chủ, mặc định http://127.0.0.1:8080
 *
 * Endpoint này không cần đăng nhập; phản hồi gồm ok, service, runtime,
 * database và hasServerKey (server đã nạp NVIDIA_API_KEY hay chưa — không lộ key).
 * Mã thoát: 0 nếu ok:true, 1 nếu server không phản hồi hoặc ok:false.
 */
function baseUrl() {
  return String(process.env.CHATBOT_BASE_URL || "http://127.0.0.1:8080").replace(/\/+$/, "");
}

const url = `${baseUrl()}/api/health`;
try {
  const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch {}
  console.log(`GET ${url} → HTTP ${res.status}`);
  console.log(json ? JSON.stringify(json, null, 2) : text);
  if (!res.ok || !json?.ok) process.exitCode = 1;
} catch (e) {
  console.error(`Không gọi được ${url}: ${e?.message || e}`);
  console.error("Kiểm tra server đã chạy (npm run dev ở gốc dự án) và CHATBOT_BASE_URL đúng cổng chưa.");
  process.exitCode = 1;
}
