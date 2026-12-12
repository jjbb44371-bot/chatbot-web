// 02 — Chatbot stream qua mock SSE ("Xin chào" đủ delta + [DONE]);
// model ngoài danh sách probe bị từ chối 400 model_not_allowed.
// Quy trình: probe bằng tài khoản tạm để có danh sách thật, chọn id hợp lệ
// từ đó; id bịa dùng cho test từ chối được kiểm tra là KHÔNG nằm trong danh
// sách vừa probe.
import { test, after } from "node:test";
import { acquireFileLock } from "./helpers/file-lock.mjs";
const releaseIntegrationLock = await acquireFileLock();
after(() => releaseIntegrationLock());
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { setupIntegration, getValidModel, chatStream } from "./helpers/auth.mjs";
import { textItem } from "./helpers/mock-provider.mjs";

test("chat stream nhận đủ delta + [DONE]; model bịa bị 400 model_not_allowed", { timeout: 600000 }, async (t) => {
  const ctx = await setupIntegration(t, { script: [textItem("Xin chào, mình là trợ lý kiểm thử.")] });

  const { model, record } = await getValidModel(ctx.baseUrl, ctx.user.token);
  assert.ok(record.working.length > 0, "probe phải có ít nhất một model working");

  // Mẫu hợp lệ lấy từ danh sách probe -> stream qua mock.
  const ok = await chatStream(ctx.baseUrl, {
    token: ctx.user.token,
    message: "Chào bạn, hãy giới thiệu ngắn gọn",
    model,
  });
  assert.equal(ok.status, 200, ok.text.slice(0, 400));
  assert.equal(ok.parsed.done, true, "SSE phải kết thúc bằng [DONE]");
  assert.ok(
    ok.parsed.content.includes("Xin chào"),
    `nội dung stream phải chứa "Xin chào", nhận được: ${JSON.stringify(ok.parsed.content)}`,
  );

  // Id bịa chắc chắn không có trong danh sách vừa probe -> bị từ chối.
  const fake = `nvidia/khong-ton-tai-${crypto.randomBytes(4).toString("hex")}`;
  assert.ok(!record.working.includes(fake), "fake id không được nằm trong danh sách probe");
  const bad = await chatStream(ctx.baseUrl, {
    token: ctx.user.token,
    message: "Chào bạn",
    model: fake,
  });
  assert.equal(bad.status, 400, bad.text.slice(0, 400));
  assert.equal(bad.json?.code, "model_not_allowed");

  assert.equal(ctx.mock.remaining, 0, "kịch bản stream phải được tiêu thụ đúng một lần");
});
