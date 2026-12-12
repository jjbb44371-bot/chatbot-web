// 06 — Memory endpoint: ghi bộ nhớ bằng import trực tiếp service
// (coding-agent/src/services/memory.js applyMemoryAction với userId thật
// của tài khoản tạm, baseDir mặc định như server dùng), rồi
// GET /api/coding/memory trả đúng nội dung; GET không token bị 401.
import { test, after } from "node:test";
import { acquireFileLock } from "./helpers/file-lock.mjs";
const releaseIntegrationLock = await acquireFileLock();
after(() => releaseIntegrationLock());
import assert from "node:assert/strict";
import { setupIntegration, api } from "./helpers/auth.mjs";
import { applyMemoryAction } from "../../coding-agent/src/services/memory.js";

const MARKER = "MEMORY-MARKER-TICH-HOP-2468";

test("applyMemoryAction ghi thật -> GET /api/coding/memory đúng nội dung; không token 401", { timeout: 300000 }, async (t) => {
  const ctx = await setupIntegration(t);
  const userId = ctx.user.user.id;
  assert.ok(Number.isInteger(userId) && userId > 0, "cần userId thật từ tài khoản tạm");

  const applied = applyMemoryAction(userId, {
    action: "add", target: "memory",
    content: `Người dùng thích chủ đề kiểm thử ${MARKER}`,
  });
  assert.equal(applied.ok, true);
  assert.ok(String(applied.content).includes(MARKER));

  const mem = await api(ctx.baseUrl, "/api/coding/memory", { token: ctx.user.token });
  assert.equal(mem.status, 200, mem.text.slice(0, 300));
  assert.ok(
    String(mem.json?.memory || "").includes(MARKER),
    `GET /api/coding/memory phải trả đúng marker đã ghi, nhận: ${JSON.stringify(mem.json)}`,
  );

  const noToken = await api(ctx.baseUrl, "/api/coding/memory");
  assert.equal(noToken.status, 401, noToken.text.slice(0, 300));
});
