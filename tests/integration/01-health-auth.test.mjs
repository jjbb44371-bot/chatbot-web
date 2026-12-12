// 01 — GET /api/health, đăng ký + đăng nhập, GET /api/auth/me,
// đăng nhập sai mật khẩu bị từ chối 401.
import { test, after } from "node:test";
import { acquireFileLock } from "./helpers/file-lock.mjs";
// Lấy khoá liên tiến trình ngay ở top-level (trước khi đồng hồ timeout của
// test bắt đầu) để các test file song song xếp hàng tuần tự dùng chung DB.
const releaseIntegrationLock = await acquireFileLock();
after(() => releaseIntegrationLock());
import assert from "node:assert/strict";
import { setupIntegration, api, registerUser, loginUser } from "./helpers/auth.mjs";

test("health + register/login + /api/auth/me, sai mật khẩu bị 401", { timeout: 300000 }, async (t) => {
  const ctx = await setupIntegration(t, { withUser: false });

  const health = await api(ctx.baseUrl, "/api/health");
  assert.equal(health.status, 200, health.text);
  assert.equal(health.json.ok, true);
  assert.equal(health.json.hasServerKey, true, "env test phải có NVIDIA_API_KEY=test-mock-key");

  const reg = await registerUser(ctx.baseUrl);
  assert.equal(reg.status, 201, reg.text);
  assert.equal(typeof reg.json.token, "string");
  assert.ok(reg.json.token.length >= 32);
  assert.equal(reg.json.user.username, reg.username);
  assert.equal(typeof reg.json.user.id, "number");
  assert.ok(reg.json.user.id > 0);
  ctx.trackCleanupUser({ user: reg.json.user });

  const me = await api(ctx.baseUrl, "/api/auth/me", { token: reg.json.token });
  assert.equal(me.status, 200, me.text);
  assert.deepEqual(me.json.user, reg.json.user);

  const meNoToken = await api(ctx.baseUrl, "/api/auth/me");
  assert.equal(meNoToken.status, 401, meNoToken.text);

  const wrong = await loginUser(ctx.baseUrl, reg.username, "Sai-mat-khau-123");
  assert.equal(wrong.status, 401, wrong.text);
  assert.equal(wrong.json?.code, "invalid_credentials");

  const login = await loginUser(ctx.baseUrl, reg.username, reg.password);
  assert.equal(login.status, 200, login.text);
  assert.equal(login.json.user.username, reg.username);
  assert.equal(login.json.user.id, reg.json.user.id);

  const meAfterLogin = await api(ctx.baseUrl, "/api/auth/me", { token: login.json.token });
  assert.equal(meAfterLogin.status, 200, meAfterLogin.text);
  assert.deepEqual(meAfterLogin.json.user, reg.json.user);
});
