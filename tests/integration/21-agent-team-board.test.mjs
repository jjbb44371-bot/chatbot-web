// 21 — Agent Team đúng mô hình Claude Code: lead tạo nhiệm vụ trên bảng
// chung có phụ thuộc, mở teammates đặt tên chạy song song; teammates tự
// nhận việc, nhắn broadcast cho nhau qua hộp thư; lead đọc bảng, tạo file
// và đạt mục tiêu. Trạng thái nhóm tra cứu được qua /sessions/:id/team.
import { test, after } from "node:test";
import { acquireFileLock } from "./helpers/file-lock.mjs";
const releaseIntegrationLock = await acquireFileLock();
after(() => releaseIntegrationLock());
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { setupIntegration, getValidModel, codingChatWithRetry, makeTempWorkspace, api } from "./helpers/auth.mjs";
import { textItem, toolItem } from "./helpers/mock-provider.mjs";

function allMessageText(body) {
  return (body?.messages || []).map((m) => (typeof m.content === "string" ? m.content : JSON.stringify(m.content || ""))).join("\n");
}
const dynCreateDependent = () => (body) => {
  const ids = [...allMessageText(body).matchAll(/"id"\s*:\s*(\d+)/g)].map((m) => Number(m[1]));
  const dep = ids[ids.length - 1];
  return toolItem("team_task_create", { title: "Ghi nhận kết quả", assignee: "writer", dependsOn: dep }, "call_team_create_2");
};
const dynClaimFirstPending = () => (body) => {
  const m = allMessageText(body).match(/#(\d+) \[pending\]/);
  return toolItem("team_task_claim", { taskId: m ? Number(m[1]) : 0 }, "call_team_claim_" + Math.random().toString(36).slice(2, 6));
};
/* Lead chốt các nhiệm vụ còn mở bằng kết quả teammate đã trả về, trước khi
   kết thúc lượt — harness nhắc lead không kết thúc khi bảng còn việc. */
const dynLeadMarksDone = () => {
  let i = 0;
  let knownIds = [];
  return (body) => {
    const msgs = body?.messages || [];
    const sys = String(msgs[0]?.content || "");
    /* Lượt nén ngữ cảnh / rà soát mục tiêu dùng chung hàng đợi kịch bản:
       trả lời đúng dạng của chúng, không tính là một lần chốt việc. */
    if (sys.includes("nén ngữ cảnh"))
      return textItem("Tóm tắt: team đã tạo bảng việc, đọc note.txt, tạo file đầu ra; lead đang chốt các nhiệm vụ còn mở trên bảng.");
    if (sys.includes("rà soát độc lập")) return textItem(REVIEWER_DONE);
    const ids = [...new Set([...allMessageText(body).matchAll(/#(\d+) \[/g)].map((m) => Number(m[1])))];
    if (ids.length) knownIds = ids;
    const id = knownIds[Math.min(i, knownIds.length - 1)] || 0;
    i++;
    return toolItem("team_task_update", { taskId: id, status: "done", result: "lead chốt theo kết quả teammate" }, `call_team_done_${i}`);
  };
};
const REVIEWER_DONE = JSON.stringify({
  achieved: true, reason: "Bảng việc đã có nhiệm vụ, hộp thư có tin và file đầu ra đã tạo.",
  criteria: [{ done: true, evidence: "team-board-output.txt đã được ghi" }],
});

test("agent team: bảng việc + mailbox + tự nhận việc + lead tổng hợp", { timeout: 900000 }, async (t) => {
  const ws = makeTempWorkspace(t, "cb-it-teamboard-");
  fs.writeFileSync(path.join(ws, "note.txt"), "dòng đầu của note cho team\n", "utf8");

  const leadMarksDone = dynLeadMarksDone();
  const ctx = await setupIntegration(t, {
    script: [
      toolItem("team_task_create", { title: "Đọc note cho team", assignee: "researcher" }, "call_team_create_1"),
      dynCreateDependent(),
      toolItem("subagent", {
        tasks: [
          { name: "researcher", profile: "explore", task: "Nhận nhiệm vụ đọc note.txt trên bảng chung rồi báo cáo phát hiện cho cả nhóm" },
          { name: "writer", profile: "explore", task: "Đọc note.txt và chuẩn bị phần ghi nhận" },
        ],
      }, "call_team_spawn"),
      dynClaimFirstPending(),
      toolItem("team_task_list", {}, "call_team_list_child"),
      toolItem("team_send_message", { to: "everyone", body: "Phát hiện của thành viên: note.txt có dòng đầu cho team" }, "call_team_send"),
      toolItem("team_read_inbox", {}, "call_team_inbox"),
      textItem("CHILD_DONE_A"),
      textItem("CHILD_DONE_B"),
      toolItem("team_task_list", {}, "call_team_list_lead"),
      toolItem("write", { path: "team-board-output.txt", content: "board-ok\n" }, "call_team_write"),
      leadMarksDone,
      leadMarksDone,
      leadMarksDone,
      textItem("TEAM2_FINAL: team đã hoàn thành bảng việc và tạo file đầu ra."),
      textItem(REVIEWER_DONE),
    ],
  });
  const { model } = await getValidModel(ctx.baseUrl, ctx.user.token);

  const r = await codingChatWithRetry(ctx.baseUrl, ctx.user.token, {
    message: "Tạo hồ sơ dự án mẫu bằng agent team: đọc note.txt rồi ghi file kết quả",
    workspace: ws, model, permissionMode: "accept",
    extraBody: { goal: "Tạo hồ sơ dự án mẫu bằng agent team", team: true },
  }, ctx.mock);
  assert.equal(r.status, 200, r.text.slice(0, 600));
  assert.ok(r.text.includes("TEAM2_FINAL"), `lead phải tổng hợp và kết thúc, nhận: ${r.text}`);
  assert.equal(fs.readFileSync(path.join(ws, "team-board-output.txt"), "utf8"), "board-ok\n");
  assert.ok(r.sessionId);

  const teamRes = await api(ctx.baseUrl, `/api/coding/sessions/${r.sessionId}/team`, { token: ctx.user.token });
  assert.equal(teamRes.status, 200, teamRes.text.slice(0, 400));
  const tasks = teamRes.json.team?.tasks || [];
  assert.equal(tasks.length, 2, `bảng nhóm phải có 2 nhiệm vụ: ${JSON.stringify(tasks)}`);
  assert.equal(tasks[1].dependsOn, tasks[0].id, "nhiệm vụ hai phải chờ nhiệm vụ một");
  assert.ok(["in_progress", "done"].includes(tasks[0].status), `nhiệm vụ đầu phải đã được nhận việc: ${JSON.stringify(tasks[0])}`);
  const messages = teamRes.json.team?.recentMessages || [];
  assert.ok(messages.some((m) => String(m.body).includes("Phát hiện của thành viên")),
    `hộp thư phải có tin broadcast giữa các thành viên: ${JSON.stringify(messages).slice(0, 500)}`);
  assert.ok(messages.some((m) => m.to === "lead" && String(m.body).includes("[idle]")),
    "thành viên phải tự động báo idle về lead khi xong lượt");

  const ses = await api(ctx.baseUrl, `/api/coding/sessions/${r.sessionId}`, { token: ctx.user.token });
  assert.ok((ses.json.events || []).some((e) => e.kind === "team"), "snapshot bảng nhóm phải được lưu vào timeline");
  assert.ok((ses.json.events || []).some((e) => e.kind === "goal_marker" && e.payload?.status === "achieved"), "mục tiêu phải đạt ở cuối");
});
