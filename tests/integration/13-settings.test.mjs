// 13 — Settings: PUT /api/settings với model bịa ngoài danh sách bị 400;
// với model hợp lệ (lấy từ danh sách probe) được 200 và GET lại đúng.
import { test, after } from "node:test";
import { acquireFileLock } from "./helpers/file-lock.mjs";
const releaseIntegrationLock = await acquireFileLock();
after(() => releaseIntegrationLock());
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { setupIntegration, getValidModel, api } from "./helpers/auth.mjs";

test("settings: model bịa 400 model_not_allowed, model hợp lệ 200 và GET lại đúng", { timeout: 600000 }, async (t) => {
  const ctx = await setupIntegration(t);
  const token = ctx.user.token;
  const { model, record } = await getValidModel(ctx.baseUrl, token);

  const fake = `nvidia/khong-ton-tai-${crypto.randomBytes(4).toString("hex")}`;
  assert.ok(!record.working.includes(fake), "fake id không được nằm trong danh sách probe");
  const bad = await api(ctx.baseUrl, "/api/settings", { method: "PUT", token, body: { model: fake } });
  assert.equal(bad.status, 400, bad.text.slice(0, 300));
  assert.equal(bad.json?.code, "model_not_allowed");

  const good = await api(ctx.baseUrl, "/api/settings", { method: "PUT", token, body: { model } });
  assert.equal(good.status, 200, good.text.slice(0, 300));
  assert.equal(good.json?.model, model, "PUT response phải phản ánh model hợp lệ vừa lưu");

  const got = await api(ctx.baseUrl, "/api/settings", { token });
  assert.equal(got.status, 200, got.text.slice(0, 300));
  assert.equal(got.json?.model, model, "GET /api/settings phải trả đúng model đã lưu");
});
