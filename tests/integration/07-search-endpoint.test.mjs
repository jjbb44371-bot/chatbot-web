// 07 — Search endpoint: tạo phiên coding qua chat với mock (tin nhắn chứa
// từ khoá đặc biệt duy nhất), rồi GET /api/coding/search?q=<từ khoá> tìm
// thấy đúng phiên đó; q ngắn (<2 ký tự) trả rỗng.
import { test, after } from "node:test";
import { acquireFileLock } from "./helpers/file-lock.mjs";
const releaseIntegrationLock = await acquireFileLock();
after(() => releaseIntegrationLock());
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { setupIntegration, getValidModel, codingChatWithRetry, makeTempWorkspace, api } from "./helpers/auth.mjs";
import { textItem } from "./helpers/mock-provider.mjs";

test("search tìm thấy phiên chứa từ khoá đặc biệt; q ngắn trả rỗng", { timeout: 600000 }, async (t) => {
  const token = `quasar${crypto.randomBytes(4).toString("hex")}zx9`;
  const ws = makeTempWorkspace(t);

  const ctx = await setupIntegration(t, { script: [textItem("Đã ghi nhận từ khoá của bạn.")] });
  const { model } = await getValidModel(ctx.baseUrl, ctx.user.token);

  const chat = await codingChatWithRetry(ctx.baseUrl, ctx.user.token, {
    message: `Hãy nhớ từ khoá đặc biệt ${token} cho phiên này`,
    workspace: ws, model, permissionMode: "accept",
  }, ctx.mock);
  assert.equal(chat.status, 200, chat.text.slice(0, 500));
  assert.ok(chat.sessionId, "phải lấy được sessionId của phiên vừa tạo");

  const found = await api(ctx.baseUrl, `/api/coding/search?q=${encodeURIComponent(token)}`, { token: ctx.user.token });
  assert.equal(found.status, 200, found.text.slice(0, 300));
  const results = found.json?.results || [];
  assert.ok(
    results.some((r) => r.sessionId === chat.sessionId),
    `kết quả search phải chứa đúng phiên ${chat.sessionId}, nhận: ${JSON.stringify(results)}`,
  );

  const short = await api(ctx.baseUrl, "/api/coding/search?q=a", { token: ctx.user.token });
  assert.equal(short.status, 200, short.text.slice(0, 300));
  assert.deepEqual(short.json?.results, [], "q ngắn 1 ký tự phải trả results rỗng");

  const noToken = await api(ctx.baseUrl, `/api/coding/search?q=${encodeURIComponent(token)}`);
  assert.equal(noToken.status, 401);
});
