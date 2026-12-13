// 15 — Bảo mật đăng nhập: khóa sau 5 lần sai, vòng đời token (liệt kê /
// thu hồi một phiên / đăng xuất mọi nơi khác), đổi mật khẩu thu hồi phiên
// cũ, token chỉ lưu bản băm trong DB.
import { test, after } from "node:test";
import { acquireFileLock } from "./helpers/file-lock.mjs";
const releaseIntegrationLock = await acquireFileLock();
after(() => releaseIntegrationLock());
import assert from "node:assert/strict";
import { setupIntegration, api, registerUser, loginUser } from "./helpers/auth.mjs";
import { cleanupTestUser } from "./helpers/cleanup.mjs";
import { db } from "../../src/db.js";

test("auth security: lockout, quản lý token, đổi mật khẩu, token lưu dạng băm", { timeout: 900000 }, async (t) => {
  const ctx = await setupIntegration(t, { withUser: false });

  // --- Khóa đăng nhập sau 5 lần sai (chống dò mật khẩu) ---
  const regB = await registerUser(ctx.baseUrl);
  assert.equal(regB.status, 201, regB.text.slice(0, 300));
  ctx.trackCleanupUser({ user: regB.json.user });
  for (let i = 0; i < 5; i++) {
    const bad = await loginUser(ctx.baseUrl, regB.username, "Sai-pass-9999");
    assert.equal(bad.status, 401, `lần sai ${i + 1}: ${bad.text.slice(0, 200)}`);
  }
  const locked = await loginUser(ctx.baseUrl, regB.username, regB.password);
  assert.equal(locked.status, 429, `đăng nhập đúng cũng phải bị khóa tạm: ${locked.text.slice(0, 300)}`);
  assert.equal(locked.json?.code, "login_locked");

  // Dọn người dùng B ngay (trackCleanupUser của setup chỉ dọn một user cuối).
  await ctx.server.stop().catch(() => {});
  let errs = cleanupTestUser(regB.json.user.id);
  if (errs.length) { await new Promise((r) => setTimeout(r, 1500)); errs = cleanupTestUser(regB.json.user.id); }
  assert.deepEqual(errs, []);
  // Khởi động lại server con qua setup mới cho phần còn lại.
  const ctx2 = await setupIntegration(t, { withUser: false });
  const base = ctx2.baseUrl;

  // --- Vòng đời token ---
  const regA = await registerUser(base);
  assert.equal(regA.status, 201, regA.text.slice(0, 300));
  ctx2.trackCleanupUser({ user: regA.json.user });
  const tokenA1 = regA.json.token;
  const login2 = await loginUser(base, regA.username, regA.password);
  assert.equal(login2.status, 200, login2.text.slice(0, 300));
  const tokenA2 = login2.json.token;
  assert.notEqual(tokenA1, tokenA2);

  let list = await api(base, "/api/auth/tokens", { token: tokenA1 });
  assert.equal(list.status, 200, list.text.slice(0, 300));
  assert.ok(list.json.tokens.length >= 2, JSON.stringify(list.json));
  assert.equal(list.json.tokens.filter((x) => x.current).length, 1, "đúng một phiên hiện tại được đánh dấu current");
  const other = list.json.tokens.find((x) => !x.current);
  assert.ok(other?.id, "phiên khác phải có id để thu hồi");

  const revoke = await api(base, `/api/auth/tokens/${encodeURIComponent(other.id)}`, { method: "DELETE", token: tokenA1 });
  assert.equal(revoke.status, 200, revoke.text.slice(0, 300));
  const meRevoked = await api(base, "/api/auth/me", { token: tokenA2 });
  assert.equal(meRevoked.status, 401, "token bị thu hồi không dùng được nữa");
  const meAlive = await api(base, "/api/auth/me", { token: tokenA1 });
  assert.equal(meAlive.status, 200, "token hiện tại vẫn sống sau khi thu hồi phiên khác");

  // Đăng xuất mọi nơi khác: giữ token hiện tại, giết các phiên còn lại.
  const login3 = await loginUser(base, regA.username, regA.password);
  const tokenA3 = login3.json.token;
  const logoutAll = await api(base, "/api/auth/logout-all", { method: "POST", token: tokenA1, body: {} });
  assert.equal(logoutAll.status, 200, logoutAll.text.slice(0, 300));
  assert.equal((await api(base, "/api/auth/me", { token: tokenA3 })).status, 401);
  assert.equal((await api(base, "/api/auth/me", { token: tokenA1 })).status, 200);

  // --- Đổi mật khẩu: sai mật khẩu hiện tại bị từ chối; đúng thì thu hồi phiên cũ ---
  const wrongChange = await api(base, "/api/auth/change-password", {
    method: "POST", token: tokenA1, body: { currentPassword: "Sai-pass-9999", newPassword: "Moi-pass-12345" },
  });
  assert.equal(wrongChange.status, 401, wrongChange.text.slice(0, 300));
  const login4 = await api(base, "/api/auth/login", { method: "POST", body: { username: regA.username, password: regA.password } });
  const tokenA4 = login4.json.token;
  const change = await api(base, "/api/auth/change-password", {
    method: "POST", token: tokenA1, body: { currentPassword: regA.password, newPassword: "Moi-pass-12345" },
  });
  assert.equal(change.status, 200, change.text.slice(0, 300));
  assert.equal((await api(base, "/api/auth/me", { token: tokenA4 })).status, 401, "phiên cũ phải bị thu hồi sau đổi mật khẩu");
  assert.equal((await api(base, "/api/auth/me", { token: tokenA1 })).status, 200, "phiên hiện tại được giữ");
  assert.equal((await loginUser(base, regA.username, regA.password)).status, 401, "mật khẩu cũ không đăng nhập được nữa");
  assert.equal((await loginUser(base, regA.username, "Moi-pass-12345")).status, 200, "mật khẩu mới đăng nhập được");

  // --- Token trong DB chỉ là bản băm SHA-256, không phải token thô ---
  const rows = db.prepare("SELECT token FROM auth_tokens WHERE user_id = ?").all(regA.json.user.id);
  assert.ok(rows.length >= 1);
  for (const r of rows) {
    assert.match(r.token, /^[a-f0-9]{64}$/, "token lưu trong DB phải là băm hex 64 ký tự");
    assert.ok(![tokenA1, tokenA2, tokenA3, tokenA4].includes(r.token), "không được lưu token thô");
  }
});
