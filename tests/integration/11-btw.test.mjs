// 11 — Btw: POST /api/coding/btw với mock trả câu trả lời — kiểm tra
// answer; không token bị 401.
import { test, after } from "node:test";
import { acquireFileLock } from "./helpers/file-lock.mjs";
const releaseIntegrationLock = await acquireFileLock();
after(() => releaseIntegrationLock());
import assert from "node:assert/strict";
import { setupIntegration, api } from "./helpers/auth.mjs";
import { textItem } from "./helpers/mock-provider.mjs";

const ANSWER = "Đáp án nhanh từ mock cho câu hỏi phụ btw.";

test("btw trả answer từ mock; không token bị 401", { timeout: 300000 }, async (t) => {
  const ctx = await setupIntegration(t, { script: [textItem(ANSWER)] });

  const noToken = await api(ctx.baseUrl, "/api/coding/btw", {
    method: "POST", body: { question: "Câu hỏi phụ không token?" },
  });
  assert.equal(noToken.status, 401, noToken.text.slice(0, 300));

  const ok = await api(ctx.baseUrl, "/api/coding/btw", {
    method: "POST", token: ctx.user.token,
    body: { question: "Trong lúc làm việc chính, cho hỏi nhanh một ý?" },
  });
  assert.equal(ok.status, 200, ok.text.slice(0, 400));
  assert.equal(ok.json?.answer, ANSWER);
  assert.equal(ctx.mock.remaining, 0, "btw hợp lệ phải tiêu thụ đúng một kịch bản");
});
