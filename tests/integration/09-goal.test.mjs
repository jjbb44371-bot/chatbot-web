// 09 — Goal: tạo phiên coding bằng một lượt chat mock, rồi POST goal
// set / pause / resume / clear — kiểm tra status trả về từng bước qua API.
import { test, after } from "node:test";
import { acquireFileLock } from "./helpers/file-lock.mjs";
const releaseIntegrationLock = await acquireFileLock();
after(() => releaseIntegrationLock());
import assert from "node:assert/strict";
import { setupIntegration, getValidModel, codingChatWithRetry, makeTempWorkspace, api } from "./helpers/auth.mjs";
import { textItem } from "./helpers/mock-provider.mjs";

const GOAL = "Hoàn thành bộ kiểm thử tích hợp và báo cáo kết quả";

test("goal: set active -> pause -> resume active -> clear cleared", { timeout: 600000 }, async (t) => {
  const ws = makeTempWorkspace(t);
  const ctx = await setupIntegration(t, { script: [textItem("Đã nhận nhiệm vụ cho phiên goal.")] });
  const token = ctx.user.token;
  const { model } = await getValidModel(ctx.baseUrl, token);

  const chat = await codingChatWithRetry(ctx.baseUrl, token, {
    message: "Chào phiên goal, xác nhận đã sẵn sàng",
    workspace: ws, model, permissionMode: "accept",
  }, ctx.mock);
  assert.equal(chat.status, 200, chat.text.slice(0, 500));
  const sid = chat.sessionId;
  assert.ok(sid, "phải lấy được sessionId");

  const goalUrl = `/api/coding/sessions/${sid}/goal`;
  const set = await api(ctx.baseUrl, goalUrl, { method: "POST", token, body: { action: "set", goal: GOAL } });
  assert.equal(set.status, 200, set.text.slice(0, 300));
  assert.equal(set.json?.status, "active");
  assert.equal(set.json?.goal, GOAL);

  const pause = await api(ctx.baseUrl, goalUrl, { method: "POST", token, body: { action: "pause" } });
  assert.equal(pause.status, 200, pause.text.slice(0, 300));
  assert.equal(pause.json?.status, "paused");
  assert.equal(pause.json?.goal, GOAL);

  const resume = await api(ctx.baseUrl, goalUrl, { method: "POST", token, body: { action: "resume" } });
  assert.equal(resume.status, 200, resume.text.slice(0, 300));
  assert.equal(resume.json?.status, "active");
  assert.equal(resume.json?.goal, GOAL);

  const cleared = await api(ctx.baseUrl, goalUrl, { method: "POST", token, body: { action: "clear" } });
  assert.equal(cleared.status, 200, cleared.text.slice(0, 300));
  assert.equal(cleared.json?.status, "cleared");
  assert.equal(cleared.json?.goal, "");
});
