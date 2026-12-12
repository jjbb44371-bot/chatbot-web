#!/usr/bin/env node
/**
 * check-open-ports.mjs — Quét các cổng phổ biến trên 127.0.0.1 bằng kết nối TCP, timeout ngắn.
 *
 * Cách dùng:
 *   node scripts/check-open-ports.mjs [--host <địa-chỉ>] [--ports <danh-sách>] [--timeout <ms>]
 *
 * Tham số:
 *   --host <địa-chỉ>    máy chủ đích (mặc định 127.0.0.1; chỉ dùng nội bộ/kiểm thử hợp pháp)
 *   --ports <danh-sách> cổng cách nhau bằng dấu phẩy, ví dụ "22,80,8080"
 *                       (mặc định: 22,80,443,3000,3100,3200,5173,8000,8080,8081,9000)
 *   --timeout <ms>      thời gian chờ tối đa cho mỗi cổng (mặc định 300)
 *   --help, -h          hiện hướng dẫn này
 *
 * Chỉ thử bắt tay TCP (connect) rồi đóng ngay, không gửi dữ liệu ứng dụng nào.
 * Mã thoát: 0 nếu quét xong (kể cả không cổng nào mở), 2 nếu tham số sai.
 */
import net from "node:net";

const argv = process.argv.slice(2);
if (argv.includes("--help") || argv.includes("-h")) {
  console.log("check-open-ports.mjs [--host 127.0.0.1] [--ports 8080, ...] [--timeout 300]");
  process.exit(0);
}

let host = "127.0.0.1";
let portsText = "22,80,443,3000,3100,3200,5173,8000,8080,8081,9000";
let timeoutMs = 300;
for (let i = 0; i < argv.length; i++) {
  const arg = argv[i];
  if (arg === "--host") host = argv[++i] ?? host;
  else if (arg.startsWith("--host=")) host = arg.slice("--host=".length);
  else if (arg === "--ports") portsText = argv[++i] ?? portsText;
  else if (arg.startsWith("--ports=")) portsText = arg.slice("--ports=".length);
  else if (arg === "--timeout") timeoutMs = Number(argv[++i]);
  else if (arg.startsWith("--timeout=")) timeoutMs = Number(arg.slice("--timeout=".length));
  else {
    console.error(`Tham số không nhận dạng được: ${arg}`);
    process.exit(2);
  }
}

const ports = [...new Set(
  portsText.split(",").map((s) => Number(s.trim())).filter((n) => Number.isInteger(n) && n > 0 && n <= 65535),
)].sort((a, b) => a - b);
if (!ports.length || !Number.isFinite(timeoutMs) || timeoutMs <= 0) {
  console.error("--ports phải có ít nhất một cổng hợp lệ và --timeout phải dương.");
  process.exit(2);
}

function probePort(port) {
  return new Promise((resolve) => {
    const socket = net.connect({ host, port });
    let settled = false;
    const finish = (open, note) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve({ port, open, note });
    };
    socket.setTimeout(timeoutMs);
    socket.once("connect", () => finish(true, "kết nối được"));
    socket.once("timeout", () => finish(false, `timeout sau ${timeoutMs}ms`));
    socket.once("error", (err) => finish(false, err.code || err.message));
  });
}

const results = await Promise.all(ports.map(probePort));
console.log(`Quét ${host}: ${ports.length} cổng, timeout ${timeoutMs}ms/cổng`);
for (const r of results) {
  console.log(`- ${host}:${r.port} ${r.open ? "MỞ" : "đóng"} (${r.note})`);
}
const openCount = results.filter((r) => r.open).length;
console.log(`Kết quả: ${openCount} cổng đang mở.`);
