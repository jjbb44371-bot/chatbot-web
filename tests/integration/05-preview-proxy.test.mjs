// 05 — Preview proxy: dựng HTTP server đích nhỏ (HTML có
// <script src="/main.js"> + marker + title), qua server đã boot gọi
// GET /api/coding/preview/<port>/ — kiểm tra đường dẫn asset đã viết lại,
// đoạn script picker có marker __codingPicker, tiêu đề còn nguyên; rồi gọi
// tiếp đường dẫn asset đã viết lại và kiểm tra đúng nội dung server đích.
import { test, after } from "node:test";
import { acquireFileLock } from "./helpers/file-lock.mjs";
const releaseIntegrationLock = await acquireFileLock();
after(() => releaseIntegrationLock());
import assert from "node:assert/strict";
import http from "node:http";
import { setupIntegration, api } from "./helpers/auth.mjs";

const DEST_TITLE = "Trang đích xem trước 5310";
const DEST_BODY = "DEST-BODY-MARKER-5310";
const DEST_JS = "console.log('DEST-MAIN-JS-MARKER-5310');";

async function startDestServer(t) {
  const server = http.createServer((req, res) => {
    const p = new URL(req.url, "http://127.0.0.1").pathname;
    if (p === "/" || p === "/index.html") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      return res.end(
        `<!doctype html><html><head><title>${DEST_TITLE}</title></head>` +
        `<body><h1>Xem trước</h1><p>${DEST_BODY}</p>` +
        `<script src="/main.js"></script></body></html>`,
      );
    }
    if (p === "/main.js") {
      res.writeHead(200, { "Content-Type": "text/javascript; charset=utf-8" });
      return res.end(DEST_JS);
    }
    res.writeHead(404, { "Content-Type": "text/plain" });
    res.end("not found");
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  t.after(async () => {
    try { server.closeAllConnections?.(); } catch {}
    await new Promise((resolve) => server.close(() => resolve()));
  });
  return server.address().port;
}

test("preview proxy viết lại asset, chèn script picker, giữ nguyên title", { timeout: 300000 }, async (t) => {
  const destPort = await startDestServer(t);
  const ctx = await setupIntegration(t);

  const rewritten = `/api/coding/preview/${destPort}/main.js`;
  const page = await api(ctx.baseUrl, `/api/coding/preview/${destPort}/`, { token: ctx.user.token });
  assert.equal(page.status, 200, `preview phải trả 200, nhận HTTP ${page.status}: ${page.text.slice(0, 400)}`);
  assert.ok(page.text.includes(DEST_TITLE), "tiêu đề trang đích phải còn nguyên");
  assert.ok(page.text.includes(DEST_BODY), "nội dung trang đích phải có marker");
  assert.ok(
    page.text.includes(rewritten),
    `HTML phải chứa đường dẫn asset đã viết lại "${rewritten}", nhận:\n${page.text.slice(0, 800)}`,
  );
  assert.ok(page.text.includes("__codingPicker"), "response phải chứa đoạn script picker __codingPicker");

  const asset = await api(ctx.baseUrl, rewritten, { token: ctx.user.token });
  assert.equal(asset.status, 200, `asset đã viết lại phải tải được, HTTP ${asset.status}: ${asset.text.slice(0, 200)}`);
  assert.ok(asset.text.includes("DEST-MAIN-JS-MARKER-5310"), "asset phải là nội dung của server đích");
});
