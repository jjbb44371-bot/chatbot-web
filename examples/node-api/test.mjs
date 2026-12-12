// Test cho ví dụ node-api bằng node:test tích hợp sẵn của Node >= 22.
// Chạy: node --test test.mjs   (hoặc npm test)
import test from "node:test";
import assert from "node:assert/strict";
import { routes } from "./routes.js";

test("GET /api/health trả ok", () => {
  const r = routes("GET", "/api/health", null);
  assert.equal(r.status, 200);
  assert.equal(r.body.ok, true);
});

test("POST /api/items tạo mục khi có name", () => {
  const r = routes("POST", "/api/items", { name: "mục đầu tiên" });
  assert.equal(r.status, 201);
  assert.ok(r.body.item.id >= 1);
  assert.equal(r.body.item.name, "mục đầu tiên");
});

test("POST /api/items thiếu name bị từ chối 400", () => {
  const r = routes("POST", "/api/items", {});
  assert.equal(r.status, 400);
  assert.equal(r.body.error, "name_required");
});

test("GET rồi DELETE một mục theo id", () => {
  const created = routes("POST", "/api/items", { name: "để xóa" }).body.item;
  assert.equal(routes("GET", `/api/items/${created.id}`, null).status, 200);
  assert.equal(routes("DELETE", `/api/items/${created.id}`, null).status, 200);
  assert.equal(routes("GET", `/api/items/${created.id}`, null).status, 404);
});

test("route lạ trả 404 route_not_found", () => {
  assert.equal(routes("GET", "/khong-ton-tai", null).body.error, "route_not_found");
});
