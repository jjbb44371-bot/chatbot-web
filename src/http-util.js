import http from "node:http";
export const nowIso = () => new Date().toISOString().replace(/\.\d+Z$/, "Z");

/* ================= Helpers HTTP ================= */
export function sendJson(res, status, obj) {
  const body = Buffer.from(JSON.stringify(obj), "utf8");
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": body.length,
  });
  res.end(body);
}
export function cors(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, Accept");
}
export function readBody(req, maxBytes = 32 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (c) => {
      total += c.length;
      if (total > maxBytes) {
        const e = new Error("Payload too large");
        e.code = "TOO_LARGE";
        reject(e);
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}
export async function readJson(req) {
  const raw = await readBody(req);
  if (!raw.length) return {};
  try { return JSON.parse(raw.toString("utf8")); } catch { return {}; }
}
export function resolveApiKey() {
  // Chỉ lấy key phía máy chủ (đã nạp bởi dotenv từ .env / biến môi trường).
  // Tuyệt đối không nhận API key từ trình duyệt gửi lên.
  return (process.env.NVIDIA_API_KEY || "").trim();
}
