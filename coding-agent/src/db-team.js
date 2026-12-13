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

function parseDependsOn(raw) {
  if (raw == null || raw === "") return [];
  let items;
  if (Array.isArray(raw)) items = raw;
  else {
    const s = String(raw).trim();
    if (s.startsWith("[")) {
      try { items = JSON.parse(s); }
      catch { items = s.replace(/[[\]"]/g, "").split(/[,\s]+/); }
    } else {
      items = s.split(/[,\s]+/);
    }
  }
  const out = [];
  const flat = [];
  const pushItem = (item) => {
    if (Array.isArray(item)) { for (const sub of item) pushItem(sub); return; }
    flat.push(item);
  };
  for (const item of items) pushItem(item);
  for (const item of flat) {
    const token = String(item).trim().replace(/^['"]+|['"]+$/g, "").replace(/^#/, "");
    if (!token) continue;
    const range = token.match(/^(\d+)\s*[-–]\s*(\d+)$/);
    if (range) {
      const a = Math.min(Number(range[1]), Number(range[2]));
      const b = Math.max(Number(range[1]), Number(range[2]));
      for (let n = a; n <= b && n - a < 50; n++) if (n > 0) out.push(n);
      continue;
    }
    const n = Number(token);
    if (Number.isFinite(n) && n > 0) out.push(n);
  }
  return [...new Set(out)];
}

function publicTask(r) {
  if (!r) return null;
  const deps = parseDependsOn(r.depends_on);
  return {
    id: r.id, title: r.title, detail: r.detail || "", assignee: r.assignee || "",
    status: r.status, dependsOn: deps.length === 0 ? null : deps.length === 1 ? deps[0] : deps, result: r.result || "",
    createdAt: r.created_at, updatedAt: r.updated_at,
  };
}

export function createTeamTask(sessionId, { title, detail = "", assignee = "", dependsOn = null } = {}) {
  const now = Date.now();
  const depList = parseDependsOn(dependsOn);
  const dep = depList.length === 0 ? null : depList.length === 1 ? depList[0] : JSON.stringify(depList);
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
  for (const depId of parseDependsOn(task.depends_on)) {
    const dep = stmtGetTask.get(Number(depId), String(sessionId));
    if (dep && dep.status !== "done")
      return { ok: false, error: `Nhiệm vụ bị chặn bởi nhiệm vụ #${depId} (trạng thái: ${dep.status}). Hãy làm việc khác hoặc chờ nhiệm vụ đó hoàn thành.` };
    /* Phụ thuộc trỏ tới nhiệm vụ không tồn tại (dữ liệu cũ/số 0): bỏ qua. */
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

/* Thành viên kết thúc lượt mà còn nhiệm vụ ở trạng thái in_progress:
   trả các nhiệm vụ đó về pending (giữ nguyên assignee) để lead mở đợt
   tiếp và giao lại, thay vì để bảng kẹt vĩnh viễn ở in_progress. */
export function releaseTeamTasks(sessionId, agentName) {
  const name = String(agentName || "").trim();
  if (!name) return [];
  const mine = listTeamTasks(sessionId).filter((t) => t.assignee === name && t.status === "in_progress");
  if (!mine.length) return [];
  const note = `[tự động] Thành viên ${name} kết thúc lượt khi chưa chốt nhiệm vụ — trả về pending để giao lại.`;
  const stmt = db.prepare("UPDATE team_tasks SET status = 'pending', result = ?, updated_at = ? WHERE id = ? AND session_id = ?");
  const now = Date.now();
  for (const t of mine) stmt.run(note, now, t.id, String(sessionId));
  return mine.map((t) => t.id);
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
    const depText = Array.isArray(t.dependsOn) ? t.dependsOn.join(",#") : t.dependsOn;
    lines.push(`#${t.id} [${t.status}] ${t.title}${t.assignee ? ` (owner: ${t.assignee})` : ""}${t.dependsOn ? ` (chờ #${depText})` : ""}${t.result ? ` — kết quả: ${String(t.result).slice(0, 160)}` : ""}`);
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
