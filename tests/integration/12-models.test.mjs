// 12 — Models: sau probe, GET /api/coding/models trả danh sách id có tiền
// tố nhà cung cấp (bắt đầu bằng "nvidia/") và GET /api/models cho chatbot
// cũng vậy.
import { test, after } from "node:test";
import { acquireFileLock } from "./helpers/file-lock.mjs";
const releaseIntegrationLock = await acquireFileLock();
after(() => releaseIntegrationLock());
import assert from "node:assert/strict";
import { setupIntegration, probeModels, api } from "./helpers/auth.mjs";

test("sau probe: /api/coding/models và /api/models đều là id nvidia/...", { timeout: 600000 }, async (t) => {
  const ctx = await setupIntegration(t);
  const token = ctx.user.token;

  const record = await probeModels(ctx.baseUrl, token);
  const working = record.working || [];
  assert.ok(working.length > 0, "probe phải có model working");
  assert.ok(
    working.every((id) => String(id).startsWith("nvidia/")),
    `mọi id working phải bắt đầu bằng nvidia/, nhận: ${JSON.stringify(working.slice(0, 5))}`,
  );

  const coding = await api(ctx.baseUrl, "/api/coding/models", { token });
  assert.equal(coding.status, 200, coding.text.slice(0, 300));
  const codingIds = (coding.json?.data || []).map((m) => m.id);
  assert.ok(codingIds.length > 0, "/api/coding/models phải không rỗng");
  assert.ok(
    codingIds.every((id) => String(id).startsWith("nvidia/")),
    `mọi id /api/coding/models phải bắt đầu bằng nvidia/, nhận: ${JSON.stringify(codingIds.slice(0, 5))}`,
  );
  assert.ok(codingIds.includes(working[0]), "danh sách coding phải chứa model probe đầu tiên");

  const chat = await api(ctx.baseUrl, "/api/models");
  assert.equal(chat.status, 200, chat.text.slice(0, 300));
  const chatIds = (chat.json?.data || []).map((m) => m.id);
  assert.ok(chatIds.length > 0, "/api/models phải không rỗng");
  assert.ok(
    chatIds.every((id) => String(id).startsWith("nvidia/")),
    `mọi id /api/models phải bắt đầu bằng nvidia/, nhận: ${JSON.stringify(chatIds.slice(0, 5))}`,
  );
  assert.ok(chatIds.includes(working[0]), "danh sách chatbot phải chứa model probe đầu tiên");
});
