// Test cho preview-site: node --test test.mjs
// Mở máy chủ trên cổng tạm (port 0) — không dùng cổng 8080 của dự án chính.
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "./server.mjs";
import { mimeFor, isPreviewable } from "./lib/mime.mjs";
import { buildCatalog, titleFor } from "./lib/catalog.mjs";

let server;
let base;

before(async () => {
  server = createServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

test("GET / phục vụ index có bảng file", async () => {
  const res = await fetch(`${base}/`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type"), /text\/html/);
  const html = await res.text();
  assert.match(html, /id="file-body"/);
  assert.match(html, /Bảng xem trước/);
});

test("tài nguyên tĩnh style.css và app.js đúng Content-Type", async () => {
  const css = await fetch(`${base}/style.css`);
  assert.equal(css.status, 200);
  assert.match(css.headers.get("content-type"), /text\/css/);
  assert.match(await css.text(), /table\.files/);

  const js = await fetch(`${base}/app.js`);
  assert.equal(js.status, 200);
  assert.match(js.headers.get("content-type"), /javascript/);
  assert.match(await js.text(), /\/api\/catalog/);
});

test("GET /api/catalog liệt kê file trong public/", async () => {
  const res = await fetch(`${base}/api/catalog`);
  assert.equal(res.status, 200);
  const catalog = await res.json();
  assert.ok(catalog.total >= 3);
  const paths = catalog.files.map((f) => f.path);
  assert.ok(paths.includes("/index.html"));
  assert.ok(paths.includes("/style.css"));
  assert.ok(paths.includes("/app.js"));
  const index = catalog.files.find((f) => f.path === "/index.html");
  assert.equal(index.previewable, true);
  assert.ok(index.size > 0);

  const health = await (await fetch(`${base}/api/health`)).json();
  assert.equal(health.ok, true);
});

test("chặn thoát thư mục public và route lạ", async () => {
  const traversal = await fetch(`${base}/..%2fserver.mjs`);
  assert.ok([403, 404].includes(traversal.status));
  const body = await traversal.text();
  assert.doesNotMatch(body, /createServer/);

  const unknownApi = await fetch(`${base}/api/khong-co`);
  assert.equal(unknownApi.status, 404);

  const missing = await fetch(`${base}/khong-ton-tai.txt`);
  assert.equal(missing.status, 404);
});

test("mimeFor / isPreviewable / titleFor", () => {
  assert.match(mimeFor("a.html"), /text\/html/);
  assert.match(mimeFor("a.css"), /text\/css/);
  assert.equal(mimeFor("a.bin"), "application/octet-stream");
  assert.equal(isPreviewable("a.html"), true);
  assert.equal(isPreviewable("a.bin"), false);
  assert.equal(titleFor("my-file_name.html"), "My file name");
  assert.equal(buildCatalog(new URL("./public", import.meta.url).pathname).total >= 3, true);
});
