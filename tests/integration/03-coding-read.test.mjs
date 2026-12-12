// 03 — Coding chat qua mock: lượt 1 model gọi tool `read` file trong
// workspace tạm, lượt 2 trả text kết luận. Kiểm tra tool result (nội dung
// file) được đưa lại cho model ở lượt 2 (mock ghi request) và final text đúng.
import { test, after } from "node:test";
import { acquireFileLock } from "./helpers/file-lock.mjs";
const releaseIntegrationLock = await acquireFileLock();
after(() => releaseIntegrationLock());
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { setupIntegration, getValidModel, codingChatWithRetry, makeTempWorkspace, mockSawToolContent } from "./helpers/auth.mjs";
import { textItem, toolItem } from "./helpers/mock-provider.mjs";

const MARKER = "NOI-DUNG-FILE-README-7391";
const FINAL = "Mình đã đọc file và kết luận theo nội dung bên trong.";

test("coding chat: tool read chạy thật, tool result quay lại model, final text đúng", { timeout: 600000 }, async (t) => {
  const ws = makeTempWorkspace(t);
  fs.writeFileSync(path.join(ws, "hello.txt"), `Dòng đầu tiên.\n${MARKER}\nDòng cuối.\n`, "utf8");

  const ctx = await setupIntegration(t, {
    script: [
      toolItem("read", { path: "hello.txt" }, "call_read_1"),
      textItem(FINAL),
    ],
  });
  const { model } = await getValidModel(ctx.baseUrl, ctx.user.token);

  const r = await codingChatWithRetry(ctx.baseUrl, ctx.user.token, {
    message: "Đọc file hello.txt và cho tôi kết luận",
    workspace: ws, model, permissionMode: "accept",
  }, ctx.mock);

  assert.equal(r.status, 200, r.text.slice(0, 600));
  assert.ok(r.sessionId, "phải nhận được sessionId từ SSE");
  assert.ok(
    r.events.some((e) => e.type === "tool.update" && e.part?.toolName === "read"),
    `phải có tool.update cho read, events=${JSON.stringify(r.events.map((e) => e.type))}`,
  );
  assert.ok(r.text.includes(FINAL), `final text phải chứa kết luận kịch bản, nhận được: ${JSON.stringify(r.text)}`);
  assert.ok(
    mockSawToolContent(ctx.mock, MARKER),
    "nội dung file đọc được phải xuất hiện trong messages role=tool gửi lại model ở lượt 2",
  );
  assert.equal(ctx.mock.remaining, 0, "phải tiêu thụ đúng 2 kịch bản (tool_call + text)");
});
