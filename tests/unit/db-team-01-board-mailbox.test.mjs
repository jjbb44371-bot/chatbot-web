import { test, after } from "node:test";
import assert from "node:assert/strict";
import {
  createTeamTask, listTeamTasks, claimTeamTask, updateTeamTask,
  postTeamMessage, readTeamInbox, peekTeamInbox, teamSnapshot, formatTeamBoard, deleteTeamData,
} from "../../coding-agent/src/db.js";

const SID = `test-team-${Date.now()}`;
after(() => deleteTeamData(SID));

test("bảng việc: phụ thuộc chặn nhận việc, claim độc quyền, hoàn thành mở khóa", () => {
  const t1 = createTeamTask(SID, { title: "Đọc note", assignee: "researcher" });
  const t2 = createTeamTask(SID, { title: "Ghi nhận", dependsOn: t1.id });
  assert.equal(t1.status, "pending");
  assert.equal(t2.dependsOn, t1.id);

  const blocked = claimTeamTask(SID, t2.id, "writer");
  assert.equal(blocked.ok, false);
  assert.match(blocked.error, /chặn/);

  const claim1 = claimTeamTask(SID, t1.id, "researcher");
  assert.equal(claim1.ok, true);
  assert.equal(claim1.task.status, "in_progress");
  assert.equal(claim1.task.assignee, "researcher");

  const claim2 = claimTeamTask(SID, t1.id, "writer");
  assert.equal(claim2.ok, false, "cùng một việc không được nhận hai lần");

  const done = updateTeamTask(SID, t1.id, { status: "done", result: "đã đọc xong" });
  assert.equal(done.task.status, "done");
  const claim3 = claimTeamTask(SID, t2.id, "writer");
  assert.equal(claim3.ok, true, "phụ thuộc hoàn thành thì mở khóa");

  const tasks = listTeamTasks(SID);
  assert.equal(tasks.length, 2);
  assert.equal(tasks[0].result, "đã đọc xong");
});

test("hộp thư: nhắn đích danh + broadcast, đọc đánh dấu đã đọc đúng phạm vi", () => {
  postTeamMessage(SID, "researcher", "writer", "phát hiện dòng đầu ở note");
  postTeamMessage(SID, "lead", "everyone", "mọi người chú ý hạn chót");
  postTeamMessage(SID, "writer", "lead", "đã nhận việc ghi nhận");

  const peekWriter = peekTeamInbox(SID, "writer");
  assert.equal(peekWriter.length, 2, "writer thấy thư đích danh + broadcast");

  const inbox1 = readTeamInbox(SID, "writer");
  assert.equal(inbox1.length, 2);
  assert.ok(inbox1.some((m) => m.from === "researcher"));
  assert.ok(inbox1.some((m) => m.to === "everyone"));

  const inbox2 = readTeamInbox(SID, "writer");
  assert.equal(inbox2.length, 1, "thư đích danh đã đọc không quay lại; broadcast vẫn còn");
  assert.equal(inbox2[0].to, "everyone");

  const leadInbox = readTeamInbox(SID, "lead");
  assert.ok(leadInbox.some((m) => m.body === "đã nhận việc ghi nhận"));

  const snap = teamSnapshot(SID, "lead");
  assert.equal(snap.tasks.length, 2);
  const board = formatTeamBoard(snap, "lead");
  assert.match(board, /#\d+ \[done\] Đọc note/);
});
