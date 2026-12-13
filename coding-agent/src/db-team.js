"use strict";
/* ===== Agent Team: bảng việc chung (blackboard) + hộp thư thành viên =====
   Mô hình Claude Code Agent Teams thu nhỏ vào coding.db theo phiên:
   - team_tasks: việc có phụ thuộc (depends_on); claim độc quyền bằng một
     UPDATE có điều kiện trạng thái nên hai thành viên không bao giờ nhận
     cùng một việc.
   - team_messages: hộp thư điểm-điểm/broadcast; thành viên gửi cho nhau
     theo tên ("lead", tên thành viên, hoặc "everyone"), đọc thì đánh dấu
     đã đọc (riêng broadcast giữ nguyên cho người nhận khác).
   Mọi trạng thái bền vững trong DB: tải lại trang/khởi động lại máy chủ
   đều khôi phục được bảng việc và hộp thư. */
import { db } from "./db-core.js";

const stmtInsertTask = db.prepare(
  "INSERT INTO team_tasks(session_id,title,detail,assignee,status,depends_on,result,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)"
);
const stmtListTasks = db.prepare("SELECT * FROM team_tasks WHERE session_id = ? ORDER BY id");
const stmtGetTask = db.prepare("SELECT * FROM team_tasks WHERE id = ? AND session_id = ?");
const stmtClaimTask = db.prepare(
  "UPDATE team_tasks SET status = 'in_progress', assignee = ?, updated_at = ? WHERE id = ? AND session_id = ? AND status = 'pending'"
);
const stmtInsertMessage = db.prepare(
  "INSERT INTO team_messages(session_id,from_agent,to_agent,body,created_at) VALUES(?,?,?,?,?)"
);
const stmtInbox = db.prepare(
  "SELECT * FROM team_messages WHERE session_id = ? AND (to_agent = ? AND read_at IS NULL OR to_agent = 'everyone') ORDER BY id LIMIT 100"
);
const stmtMarkRead = db.prepare("UPDATE team_messages SET read_at = ? WHERE id = ? AND to_agent = ?");
const stmtRecentMessages = db.prepare("SELECT * FROM team_messages WHERE session_id = ? ORDER BY id DESC LIMIT 30");

function publicTask(r) {
  if (!r) return null;
  return {
    id: r.id, title: r.title, detail: r.detail || "", assignee: r.assignee || "",
    status: r.status, dependsOn: r.depends_on ?? null, result: r.result || "",
    createdAt: r.created_at, updatedAt: r.updated_at,
  };
}

export function createTeamTask(sessionId, { title, detail = "", assignee = "", dependsOn = null } = {}) {
  const now = Date.now();
  const dep = dependsOn != null && Number.isFinite(Number(dependsOn)) ? Number(dependsOn) : null;
  const info = stmtInsertTask.run(
    String(sessionId), String(title || "").slice(0, 300), String(detail || "").slice(0, 2000),
    String(assignee || "").slice(0, 80), "pending", dep, "", now, now,
  );
  return publicTask(stmtGetTask.get(Number(info.lastInsertRowid), String(sessionId)));
}

export function listTeamTasks(sessionId) {
  return stmtListTasks.all(String(sessionId)).map(publicTask);
}

export function claimTeamTask(sessionId, taskId, agentName) {
  const task = stmtGetTask.get(Number(taskId), String(sessionId));
  if (!task) return { ok: false, error: `Không tìm thấy nhiệm vụ ${taskId} trong bảng nhóm.` };
  if (task.depends_on != null) {
    const dep = stmtGetTask.get(Number(task.depends_on), String(sessionId));
    if (!dep || dep.status !== "done")
      return { ok: false, error: `Nhiệm vụ bị chặn bởi nhiệm vụ #${task.depends_on} (trạng thái: ${dep?.status || "không tồn tại"}). Hãy làm việc khác hoặc chờ nhiệm vụ đó hoàn thành.` };
  }
  const info = stmtClaimTask.run(String(agentName || "member"), Date.now(), Number(taskId), String(sessionId));
  if (!info.changes) {
    const now2 = stmtGetTask.get(Number(taskId), String(sessionId));
    return { ok: false, error: `Nhiệm vụ #${taskId} đã được thành viên "${now2?.assignee || "?"}" nhận (trạng thái: ${now2?.status}).`, task: publicTask(now2) };
  }
  return { ok: true, task: publicTask(stmtGetTask.get(Number(taskId), String(sessionId))) };
}

export function updateTeamTask(sessionId, taskId, { status, result, assignee } = {}) {
  const task = stmtGetTask.get(Number(taskId), String(sessionId));
  if (!task) return { ok: false, error: `Không tìm thấy nhiệm vụ ${taskId} trong bảng nhóm.` };
  const allowed = ["pending", "in_progress", "done", "failed", "blocked"];
  const nextStatus = status && allowed.includes(status) ? status : task.status;
  const nextResult = result != null ? String(result).slice(0, 4000) : task.result;
  const nextAssignee = assignee != null ? String(assignee).slice(0, 80) : task.assignee;
  db.prepare("UPDATE team_tasks SET status = ?, result = ?, assignee = ?, updated_at = ? WHERE id = ? AND session_id = ?")
    .run(nextStatus, nextResult, nextAssignee, Date.now(), Number(taskId), String(sessionId));
  return { ok: true, task: publicTask(stmtGetTask.get(Number(taskId), String(sessionId))) };
}

export function postTeamMessage(sessionId, fromAgent, toAgent, body) {
  const info = stmtInsertMessage.run(
    String(sessionId), String(fromAgent || "member"), String(toAgent || "lead").slice(0, 80),
    String(body || "").slice(0, 4000), Date.now(),
  );
  return { id: Number(info.lastInsertRowid) };
}

/* Đọc hộp thư: trả thư chưa đọc gửi đích danh cho agent + mọi broadcast,
   đồng thời đánh dấu đã đọc cho thư đích danh. */
export function readTeamInbox(sessionId, agentName) {
  const rows = stmtInbox.all(String(sessionId), String(agentName || "lead"));
  const now = Date.now();
  const messages = rows.map((r) => {
    if (r.to_agent !== "everyone") stmtMarkRead.run(now, r.id, String(agentName || "lead"));
    return { id: r.id, from: r.from_agent, to: r.to_agent, body: r.body, createdAt: r.created_at };
  });
  return messages;
}

/* Xem thư chưa đọc mà KHÔNG đánh dấu đã đọc (để tiêm vào prompt lúc spawn). */
export function peekTeamInbox(sessionId, agentName) {
  return stmtInbox.all(String(sessionId), String(agentName || "lead"))
    .map((r) => ({ id: r.id, from: r.from_agent, to: r.to_agent, body: r.body, createdAt: r.created_at }));
}

export function teamSnapshot(sessionId, agentName = "lead") {
  const tasks = listTeamTasks(sessionId);
  const recent = stmtRecentMessages.all(String(sessionId)).reverse()
    .map((r) => ({ id: r.id, from: r.from_agent, to: r.to_agent, body: r.body, createdAt: r.created_at, readAt: r.read_at ?? null }));
  return { tasks, recentMessages: recent, unread: peekTeamInbox(sessionId, agentName) };
}

export function formatTeamBoard(snapshot, agentName = "") {
  const lines = [];
  if (!snapshot?.tasks?.length) lines.push("(bảng nhóm trống)");
  for (const t of snapshot.tasks) {
    lines.push(`#${t.id} [${t.status}] ${t.title}${t.assignee ? ` (owner: ${t.assignee})` : ""}${t.dependsOn ? ` (chờ #${t.dependsOn})` : ""}${t.result ? ` — kết quả: ${String(t.result).slice(0, 160)}` : ""}`);
  }
  const unread = snapshot.unread || [];
  if (unread.length) {
    lines.push("Tin nhắn chưa đọc:");
    for (const m of unread.slice(0, 10)) lines.push(`- từ ${m.from} tới ${m.to}: ${String(m.body).slice(0, 300)}`);
  }
  return lines.join("\n");
}

export function deleteTeamData(sessionId) {
  db.prepare("DELETE FROM team_tasks WHERE session_id = ?").run(String(sessionId));
  db.prepare("DELETE FROM team_messages WHERE session_id = ?").run(String(sessionId));
}
