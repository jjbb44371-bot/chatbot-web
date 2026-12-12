// 04 — Coding chat qua mock trả tool_call `edit` rồi lượt sau trả text:
// kiểm tra file trong workspace tạm thực sự bị sửa đúng nội dung.
import { test, after } from "node:test";
import { acquireFileLock } from "./helpers/file-lock.mjs";
const releaseIntegrationLock = await acquireFileLock();
after(() => releaseIntegrationLock());
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { setupIntegration, getValidModel, codingChatWithRetry, makeTempWorkspace, mockSawToolContent } from "./helpers/auth.mjs";
import { textItem, toolItem } from "./helpers/mock-provider.mjs";

const OLD = "dòng cũ cần sửa 8642";
const NEW = "dòng mới đã sửa bởi test tích hợp 9753";
const FINAL = "Đã sửa xong file theo yêu cầu.";

test("coding chat: tool edit sửa file thật trong workspace tạm đúng nội dung", { timeout: 600000 }, async (t) => {
  const ws = makeTempWorkspace(t);
  const file = path.join(ws, "note.txt");
  fs.writeFileSync(file, `Mở đầu.\n${OLD}\nKết thúc.\n`, "utf8");

  const ctx = await setupIntegration(t, {
    script: [
      toolItem("edit", { path: "note.txt", oldText: OLD, newText: NEW }, "call_edit_1"),
      textItem(FINAL),
    ],
  });
  const { model } = await getValidModel(ctx.baseUrl, ctx.user.token);

  const r = await codingChatWithRetry(ctx.baseUrl, ctx.user.token, {
    message: "Sửa dòng cũ trong note.txt thành dòng mới",
    workspace: ws, model, permissionMode: "accept",
  }, ctx.mock);

  assert.equal(r.status, 200, r.text.slice(0, 600));
  assert.ok(r.text.includes(FINAL), `final text đúng kịch bản, nhận được: ${JSON.stringify(r.text)}`);
  assert.ok(mockSawToolContent(ctx.mock, "Đã ghi note.txt"), "tool result của edit phải quay lại model ở lượt 2");

  const after = fs.readFileSync(file, "utf8");
  assert.equal(after, `Mở đầu.\n${NEW}\nKết thúc.\n`, "file trên đĩa phải bị sửa đúng nội dung");
  assert.ok(!after.includes(OLD), "đoạn cũ không được còn trong file");
  assert.equal(ctx.mock.remaining, 0, "phải tiêu thụ đúng 2 kịch bản (edit + text)");
});
