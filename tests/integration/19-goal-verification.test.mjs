// 19 — Goal Verification + giới hạn vòng lặp: lệnh kiểm tra độc lập do
// máy chủ tự chạy trượt (exit 3) phải ghi đè lời báo cáo "đã xong" của
// agent lẫn reviewer, agent tự thử lại có phân tích nguyên nhân, và dừng
// đúng maxAttempts đã khai; checkpoint goal_marker lưu tiến độ sau mỗi lượt.
import { test, after } from "node:test";
import { acquireFileLock } from "./helpers/file-lock.mjs";
const releaseIntegrationLock = await acquireFileLock();
after(() => releaseIntegrationLock());
import assert from "node:assert/strict";
import { setupIntegration, getValidModel, codingChatWithRetry, makeTempWorkspace, api, mockChatRequests } from "./helpers/auth.mjs";
import { textItem } from "./helpers/mock-provider.mjs";

const GOAL = "Hoàn thành việc kiểm chứng đích danh\nkiểm tra: node -e \"process.exit(3)\"\n[maxAttempts=2, maxMinutes=5]";
const REVIEWER_SAYS_DONE = JSON.stringify({
  achieved: true,
  reason: "Báo cáo nói đã hoàn thành toàn bộ.",
  criteria: [{ done: true, evidence: "báo cáo lượt làm khẳng định đã xong" }],
});

test("goal: lệnh kiểm tra độc lập trượt chặn xác nhận đạt, thử lại đúng giới hạn, checkpoint đã lưu", { timeout: 900000 }, async (t) => {
  const ws = makeTempWorkspace(t, "cb-it-goalverify-");
  const ctx = await setupIntegration(t, {
    script: [
      textItem("REPORT_ONE: tôi đã hoàn thành mọi việc."),
      textItem(REVIEWER_SAYS_DONE),
      textItem("REPORT_TWO: tôi đã sửa theo nguyên nhân và hoàn thành."),
      textItem(REVIEWER_SAYS_DONE),
    ],
  });
  const { model } = await getValidModel(ctx.baseUrl, ctx.user.token);

  const r = await codingChatWithRetry(ctx.baseUrl, ctx.user.token, {
    message: "Làm việc kiểm chứng đích danh",
    workspace: ws, model, permissionMode: "accept",
    extraBody: { goal: GOAL },
  }, ctx.mock);
  assert.equal(r.status, 200, r.text.slice(0, 500));
  assert.ok(r.text.includes("REPORT_TWO"), `agent phải tự thử lại và kết thúc ở lượt hai, nhận: ${r.text}`);
  assert.ok(!r.text.includes("đã được xác nhận đạt"), "không được xác nhận đạt khi lệnh kiểm tra độc lập trượt");

  const retryPrompts = mockChatRequests(ctx.mock)
    .flatMap((q) => (q.body?.messages || []).map((m) => String(m.content || "")))
    .filter((c) => c.includes("Lệnh kiểm tra độc lập trượt"));
  assert.ok(retryPrompts.length >= 1, "lượt thử lại phải được thông báo lệnh kiểm tra trượt kèm yêu cầu phân tích nguyên nhân");

  assert.ok(r.sessionId);
  const ses = await api(ctx.baseUrl, `/api/coding/sessions/${r.sessionId}`, { token: ctx.user.token });
  assert.equal(ses.status, 200, ses.text.slice(0, 300));
  const markers = (ses.json.events || []).filter((e) => e.kind === "goal_marker").map((e) => e.payload || {});
  assert.ok(markers.length >= 2, `mỗi lượt rà soát phải lưu một checkpoint goal_marker: ${JSON.stringify(markers).slice(0, 600)}`);
  const withVerify = markers.find((m) => Array.isArray(m.verifyResults) && m.verifyResults.length);
  assert.ok(withVerify, "checkpoint phải chứa kết quả lệnh kiểm tra độc lập");
  assert.equal(withVerify.verifyResults[0].ok, false);
  assert.equal(withVerify.maxAttempts, 2);
  const latest = markers[markers.length - 1];
  assert.equal(latest.status, "active", "chưa đạt thì mục tiêu vẫn active để tiếp tục các lượt sau");
  assert.ok((latest.progress ?? 100) < 100, "tiến độ không được ghi 100% khi kiểm tra độc lập trượt");
});
