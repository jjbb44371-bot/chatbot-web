// Test cho express-like-api: node --test test.mjs
// Mở máy chủ trên cổng tạm (port 0) rồi gọi bằng fetch nội bộ — không dùng cổng 8080.
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { createApp } from "./server.mjs";
import { Router } from "./src/router.mjs";
import { ItemStore } from "./src/store.mjs";
import { validateProductInput } from "./src/validate.mjs";

let server;
let base;
let createdId;

before(async () => {
  server = createApp({
    store: new ItemStore([
      { name: "Bàn phím cơ", price: 1200000, stock: 5 },
      { name: "Chuột không dây", price: 450000, stock: 0 },
    ]),
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

async function call(method, pathname, body) {
  const res = await fetch(`${base}${pathname}`, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}

test("GET /health và GET / trả thông tin route", async () => {
  const health = await call("GET", "/health");
  assert.equal(health.status, 200);
  assert.equal(health.json.ok, true);

  const index = await call("GET", "/");
  assert.equal(index.status, 200);
  assert.ok(index.json.routes.includes("GET /api/items/:id"));
});

test("CRUD sản phẩm: tạo 201 -> đọc -> sửa -> xoá -> 404", async () => {
  const created = await call("POST", "/api/items", { name: "Màn hình 27 inch", price: 4500000, stock: 3 });
  assert.equal(created.status, 201);
  createdId = created.json.data.id;
  assert.equal(created.json.data.name, "Màn hình 27 inch");

  const fetched = await call("GET", `/api/items/${createdId}`);
  assert.equal(fetched.status, 200);
  assert.equal(fetched.json.data.price, 4500000);

  const updated = await call("PATCH", `/api/items/${createdId}`, { price: 3990000 });
  assert.equal(updated.status, 200);
  assert.equal(updated.json.data.price, 3990000);
  assert.equal(updated.json.data.name, "Màn hình 27 inch");

  const removed = await call("DELETE", `/api/items/${createdId}`);
  assert.equal(removed.status, 200);
  assert.equal(removed.json.deleted, true);

  const gone = await call("GET", `/api/items/${createdId}`);
  assert.equal(gone.status, 404);
  assert.equal(gone.json.error.code, "not_found");
});

test("định dạng lỗi: validation 400, id sai 400, route lạ 404, method sai 405", async () => {
  const bad = await call("POST", "/api/items", { price: -5 });
  assert.equal(bad.status, 400);
  assert.equal(bad.json.error.code, "validation_error");
  assert.ok(bad.json.error.details.length >= 2);

  const badId = await call("GET", "/api/items/abc");
  assert.equal(badId.status, 400);

  const noRoute = await call("GET", "/api/khong-co");
  assert.equal(noRoute.status, 404);

  const wrongMethod = await call("PUT", "/health");
  assert.equal(wrongMethod.status, 405);
  assert.equal(wrongMethod.json.error.code, "method_not_allowed");
});

test("listItems lọc theo search và inStock", async () => {
  const all = await call("GET", "/api/items");
  assert.equal(all.status, 200);
  assert.ok(all.json.total >= 2);

  const searched = await call("GET", "/api/items?search=chu%E1%BB%99t");
  assert.equal(searched.json.total, 1);
  assert.equal(searched.json.data[0].name, "Chuột không dây");

  const inStock = await call("GET", "/api/items?inStock=true");
  assert.ok(inStock.json.data.every((i) => i.stock > 0));
});

test("router: khớp :param và phân biệt method; validateProductInput partial", () => {
  const router = new Router();
  const handler = () => ({ status: 200, body: {} });
  router.get("/x/:id", handler);
  const matched = router.match("GET", "/x/42");
  assert.equal(matched.params.id, "42");
  assert.equal(matched.handler, handler);
  assert.throws(() => router.match("POST", "/x/42"), (e) => e.status === 405);
  assert.throws(() => router.match("GET", "/y"), (e) => e.status === 404);

  assert.deepEqual(validateProductInput({ price: 10 }, { partial: true }), { price: 10 });
  assert.throws(() => validateProductInput({ name: "  ", price: 1 }), /validation_error|không hợp lệ/);
});
