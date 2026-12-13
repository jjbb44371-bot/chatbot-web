import { test, after } from "node:test";
import assert from "node:assert/strict";
import {
  createTeamTask, listTeamTasks, claimTeamTask, updateTeamTask, releaseTeamTasks,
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

test("dependsOn=0 được coi là không có phụ thuộc (lead thật đã tạo kiểu này)", () => {
  const t = createTeamTask(SID, { title: "Việc tự do", dependsOn: 0 });
  assert.equal(t.dependsOn, null);
  const claimed = claimTeamTask(SID, t.id, "researcher");
  assert.equal(claimed.ok, true);
});

test("phụ thuộc nhiều nhiệm vụ: chờ tất cả hoàn thành mới nhận được", () => {
  const a = createTeamTask(SID, { title: "Việc A" });
  const b = createTeamTask(SID, { title: "Việc B" });
  const c = createTeamTask(SID, { title: "Việc tổng hợp", dependsOn: [a.id, b.id] });
  assert.deepEqual(c.dependsOn, [a.id, b.id]);
  assert.equal(claimTeamTask(SID, c.id, "lead").ok, false);
  claimTeamTask(SID, a.id, "member-a");
  updateTeamTask(SID, a.id, { status: "done" });
  assert.equal(claimTeamTask(SID, c.id, "lead").ok, false, "vẫn chờ Việc B");
  claimTeamTask(SID, b.id, "member-b");
  updateTeamTask(SID, b.id, { status: "done" });
  assert.equal(claimTeamTask(SID, c.id, "lead").ok, true);
});

test("dependsOn nhận mảng, chuỗi '54, 55', '#54' và khoảng '54-57'", () => {
  const a = createTeamTask(SID, { title: "A" });
  const b = createTeamTask(SID, { title: "B" });
  const c = createTeamTask(SID, { title: "C" });
  const multi = createTeamTask(SID, { title: "Chuỗi", dependsOn: `${a.id}, ${b.id}` });
  assert.deepEqual(multi.dependsOn, [a.id, b.id]);
  const hash = createTeamTask(SID, { title: "Hash", dependsOn: `#${c.id}` });
  assert.equal(hash.dependsOn, c.id);
  const range = createTeamTask(SID, { title: "Khoảng", dependsOn: `${a.id}-${c.id}` });
  assert.deepEqual(range.dependsOn, [a.id, b.id, c.id]);
  const json = createTeamTask(SID, { title: "JSON", dependsOn: JSON.stringify([a.id, c.id]) });
  assert.deepEqual(json.dependsOn, [a.id, c.id]);
  const nested = createTeamTask(SID, { title: "Lồng mảng", dependsOn: [[a.id, b.id]] });
  assert.deepEqual(nested.dependsOn, [a.id, b.id], "model thật gửi dependsOn dạng mảng lồng [[147,148,149]]");
});

test("releaseTeamTasks: trả nhiệm vụ in_progress về pending, giữ assignee, nhận lại được", () => {
  const t = createTeamTask(SID, { title: "Việc bị bỏ dở", assignee: "slacker" });
  assert.equal(claimTeamTask(SID, t.id, "slacker").ok, true);
  assert.deepEqual(releaseTeamTasks(SID, "slacker"), [t.id]);
  const afterRelease = listTeamTasks(SID).find((x) => x.id === t.id);
  assert.equal(afterRelease.status, "pending");
  assert.equal(afterRelease.assignee, "slacker");
  assert.match(afterRelease.result, /tự động/);
  assert.equal(claimTeamTask(SID, t.id, "slacker").ok, true, "giao lại cho đúng người thì nhận được");
  updateTeamTask(SID, t.id, { status: "done", result: "xong khi làm lại" });
  // Không có gì in_progress của người khác thì không đụng vào.
  assert.deepEqual(releaseTeamTasks(SID, "nobody"), []);
  assert.deepEqual(releaseTeamTasks(SID, "slacker"), [], "việc đã done không bị trả về");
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
  assert.ok(snap.tasks.length >= 2);
  const board = formatTeamBoard(snap, "lead");
  assert.match(board, /#\d+ \[done\] Đọc note/);
});
