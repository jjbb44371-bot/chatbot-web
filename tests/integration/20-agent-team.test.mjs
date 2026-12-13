// 20 — Agent Team: trưởng nhóm gọi subagent song song (tasks), nhận kết
// quả, rồi tự tổng hợp tạo file dự án và đạt mục tiêu đã đặt (kèm lượt
// rà soát cuối). Đây là luồng mà lệnh /team ở giao diện khởi động.
import { test, after } from "node:test";
import { acquireFileLock } from "./helpers/file-lock.mjs";
const releaseIntegrationLock = await acquireFileLock();
after(() => releaseIntegrationLock());
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { setupIntegration, getValidModel, codingChatWithRetry, makeTempWorkspace, mockSawToolContent, api } from "./helpers/auth.mjs";
import { textItem, toolItem } from "./helpers/mock-provider.mjs";

const TEAM_TASK = [
  "Bạn là trưởng nhóm agent (team lead). Mục tiêu dự án cần hoàn thành từ đầu đến cuối: Tạo hồ sơ dự án mẫu gồm hai file ghi kết quả tổng hợp.",
  "1. Lập kế hoạch ngắn.",
  "2. Dùng subagent tasks song song để khám phá note.txt.",
  "3. Tự tổng hợp và trực tiếp tạo toàn bộ file cần thiết.",
  "4. Chạy kiểm tra liên quan và báo cáo cấu trúc + bằng chứng.",
].join("\n");
const REVIEWER_DONE = JSON.stringify({
  achieved: true,
  reason: "Hai file đã được tạo và nội dung khớp báo cáo.",
  criteria: [{ done: true, evidence: "tool result ghi team-output.txt và team-notes.txt thành công" }],
});

test("agent team: subagent song song -> trưởng nhóm tạo dự án -> mục tiêu đạt", { timeout: 900000 }, async (t) => {
  const ws = makeTempWorkspace(t, "cb-it-team-");
  fs.writeFileSync(path.join(ws, "note.txt"), "dòng đầu của note cho team\n", "utf8");

  const ctx = await setupIntegration(t, {
    script: [
      toolItem("subagent", {
        tasks: [
          { profile: "explore", task: "Đọc note.txt và cho biết dòng đầu tiên" },
          { profile: "explore", task: "Đọc note.txt và xác nhận nội dung" },
        ],
      }, "call_team_sub"),
      toolItem("read", { path: "note.txt" }, "call_team_child_read_a"),
      toolItem("read", { path: "note.txt" }, "call_team_child_read_b"),
      textItem("CHILD_A_DONE: đã đọc note.txt"),
      textItem("CHILD_B_DONE: đã đọc note.txt"),
      toolItem("write", { path: "team-output.txt", content: "team-ok\n" }, "call_team_write_1"),
      toolItem("write", { path: "team-notes.txt", content: "team-notes-ok\n" }, "call_team_write_2"),
      textItem("TEAM_FINAL: dự án mẫu đã tạo xong hai file, cấu trúc gồm team-output.txt và team-notes.txt."),
      textItem(REVIEWER_DONE),
    ],
  });
  const { model } = await getValidModel(ctx.baseUrl, ctx.user.token);

  const r = await codingChatWithRetry(ctx.baseUrl, ctx.user.token, {
    message: TEAM_TASK, workspace: ws, model, permissionMode: "accept",
    extraBody: { goal: "Tạo hồ sơ dự án mẫu gồm hai file ghi kết quả tổng hợp" },
  }, ctx.mock);
  assert.equal(r.status, 200, r.text.slice(0, 500));
  assert.ok(r.text.includes("TEAM_FINAL"), `trưởng nhóm phải tổng hợp và báo cáo cuối, nhận: ${r.text}`);

  assert.ok(
    (r.events || []).some((e) => e.type === "tool.update" && e.part?.toolName === "subagent"),
    "phải có thẻ công cụ subagent trong luồng chạy",
  );
  assert.ok(mockSawToolContent(ctx.mock, "dòng đầu của note cho team"), "các subagent con phải đọc được note.txt");

  assert.equal(fs.readFileSync(path.join(ws, "team-output.txt"), "utf8"), "team-ok\n");
  assert.equal(fs.readFileSync(path.join(ws, "team-notes.txt"), "utf8"), "team-notes-ok\n");

  assert.ok(r.sessionId);
  const ses = await api(ctx.baseUrl, `/api/coding/sessions/${r.sessionId}`, { token: ctx.user.token });
  assert.equal(ses.status, 200, ses.text.slice(0, 300));
  const achieved = (ses.json.events || []).filter((e) => e.kind === "goal_marker" && e.payload?.status === "achieved");
  assert.ok(achieved.length >= 1, "mục tiêu của team phải được xác nhận đạt và lưu checkpoint");
});
