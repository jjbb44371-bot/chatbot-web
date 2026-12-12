import * as codingDb from "../coding-agent/src/db.js";
import { createAuthToken } from "./auth.js";
/* Bộ hẹn giờ scheduled prompts (v2.2.1): tới giờ, nạp prompt thành một lượt
   nhiệm vụ mới trong phiên đã chọn bằng chính API chat nội bộ của máy chủ. */
export async function runDueSchedules(getPort) {
  let due = [];
  try { due = codingDb.dueSchedules(Date.now()); } catch { return; }
  for (const sched of due) {
    // Đánh dấu đã lấy trước để không chạy trùng khi tick chồng nhau
    codingDb.setScheduleStatus(sched.id, sched.user_id, "done");
    try {
      const token = createAuthToken(sched.user_id);
      const port = (typeof getPort === "function" ? getPort() : getPort) || 8080;
      const resp = await fetch(`http://127.0.0.1:${port}/api/coding/chat/stream`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          message: sched.prompt,
          workspace: sched.workspace,
          profile: sched.profile,
          permissionMode: sched.mode,
          model: sched.model || undefined,
          ...(sched.session_id ? { sessionId: sched.session_id } : {}),
        }),
        signal: AbortSignal.timeout(15 * 60 * 1000),
      });
      await resp.text().catch(() => "");
    } catch (e) {
      console.error("[coding-schedule]", sched.id, e?.message || e);
    }
  }
}

export function startScheduleTimer(getPort) {
  const scheduleTimer = setInterval(() => { runDueSchedules(getPort).catch(() => {}); }, 20000);
  scheduleTimer.unref?.();
  return scheduleTimer;
}
