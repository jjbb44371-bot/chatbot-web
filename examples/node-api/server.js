// Ví dụ API thuần Node (không dependency), chạy: node server.js
// Mặc định nghe 127.0.0.1:4173. Đổi cổng bằng biến PORT.
import http from "node:http";
import { routes } from "./routes.js";

const port = Number(process.env.PORT || 4173);

function readJson(req) {
  return new Promise((resolve) => {
    let data = "";
    req.on("data", (chunk) => { data += chunk; if (data.length > 1_000_000) req.destroy(); });
    req.on("end", () => {
      if (!data.trim()) return resolve(null);
      try { resolve(JSON.parse(data)); } catch { resolve(null); }
    });
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", "http://127.0.0.1");
  const body = req.method === "POST" ? await readJson(req) : null;
  const { status, body: out } = routes(req.method, url.pathname, body);
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(out));
});

server.listen(port, "127.0.0.1", () => {
  console.log(`example-node-api đang nghe tại http://127.0.0.1:${port}`);
});
