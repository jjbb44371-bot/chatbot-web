#!/usr/bin/env node
// Máy chủ tĩnh tối thiểu cho trang xem trước: phục vụ public/ + API danh mục file.
// Chạy: node server.mjs             (mặc định 127.0.0.1:3200, đổi bằng PORT/HOST)
// Test tự động dùng cổng tạm (listen 0) nên không xung đột với cổng dev của dự án chính.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { mimeFor } from "./lib/mime.mjs";
import { buildCatalog } from "./lib/catalog.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
  });
  res.end(body);
}

export function createServer({ publicDir = path.join(HERE, "public") } = {}) {
  const root = path.resolve(publicDir);

  return http.createServer((req, res) => {
    const url = new URL(req.url || "/", "http://127.0.0.1");
    const pathname = decodeURIComponent(url.pathname);
    const method = req.method || "GET";

    if (pathname === "/api/health") {
      if (method !== "GET") return sendJson(res, 405, { error: "method_not_allowed" });
      return sendJson(res, 200, { ok: true, service: "preview-site" });
    }
    if (pathname === "/api/catalog") {
      if (method !== "GET") return sendJson(res, 405, { error: "method_not_allowed" });
      return sendJson(res, 200, buildCatalog(root));
    }
    if (pathname.startsWith("/api/")) {
      return sendJson(res, 404, { error: "not_found", path: pathname });
    }
    if (method !== "GET" && method !== "HEAD") {
      return sendJson(res, 405, { error: "method_not_allowed" });
    }

    const rel = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
    const full = path.resolve(root, rel);
    // Chặn thoát khỏi thư mục public bằng ".." hay đường dẫn tuyệt đối.
    if (full !== root && !full.startsWith(root + path.sep)) {
      return sendJson(res, 403, { error: "forbidden" });
    }
    fs.stat(full, (err, stat) => {
      if (err || !stat.isFile()) {
        res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
        return res.end("404 — không tìm thấy file.");
      }
      res.writeHead(200, {
        "Content-Type": mimeFor(full),
        "Content-Length": stat.size,
        "Cache-Control": "no-cache",
      });
      if (method === "HEAD") return res.end();
      fs.createReadStream(full).pipe(res);
    });
  });
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const port = Number(process.env.PORT || 3200);
  const host = process.env.HOST || "127.0.0.1";
  const server = createServer();
  server.listen(port, host, () => {
    console.log(`preview-site đang nghe tại http://${host}:${port}`);
    console.log(`Phục vụ tĩnh: ${path.join(HERE, "public")}`);
    console.log("API danh mục: /api/catalog");
  });
}
