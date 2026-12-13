"use strict";
/* ---------- Thẻ lệnh nền sống động: poll output + nút Dừng ---------- */
function ensureJobPoller(jobId, refs) {
  if (!jobId || !refs || jobPollers.has(jobId)) return;
  // Nút Dừng gắn vào thẻ công cụ (chỉ job đang chạy mới hiện)
  let killBtn = refs.outputEl.parentElement?.querySelector(`[data-job-kill="${jobId}"]`);
  if (!killBtn && refs.outputEl.parentElement) {
    killBtn = document.createElement("button");
    killBtn.type = "button";
    killBtn.className = "btn btn-danger btn-sm";
    killBtn.textContent = "Dừng lệnh nền";
    killBtn.dataset.jobKill = jobId;
    killBtn.addEventListener("click", async () => {
      killBtn.disabled = true;
      try {
        await fetch("/api/coding/jobs/" + encodeURIComponent(jobId) + "/kill", {
          method: "POST", headers: { Authorization: "Bearer " + token },
        });
      } catch (e) {}
    });
    refs.outputEl.parentElement.appendChild(killBtn);
  }
  const tick = async () => {
    try {
      const res = await fetch("/api/coding/jobs/" + encodeURIComponent(jobId), {
        headers: { Authorization: "Bearer " + token },
      });
      if (res.status === 401) { expireAuth(); stopJobPoller(jobId); return; }
      if (!res.ok) { stopJobPoller(jobId); return; }
      const data = await res.json().catch(() => ({}));
      const job = data.job;
      if (!job) { stopJobPoller(jobId); return; }
      refs.outputEl.textContent = `[${job.commandLine}] (job ${job.id} — ${job.status})\n${job.output || ""}`;
      refs.outputEl.style.display = "";
      refs.statusEl.className = "tool-status " + (job.status === "running" ? "running" : job.status === "completed" ? "completed" : "error");
      refs.statusEl.textContent = job.status === "running" ? "Đang chạy nền" : job.status === "completed" ? "Hoàn thành" : job.status === "killed" ? "Đã dừng" : "Kết thúc có lỗi";
      if (job.status !== "running") {
        if (killBtn) killBtn.style.display = "none";
        stopJobPoller(jobId);
      }
    } catch (e) { stopJobPoller(jobId); }
  };
  tick();
  const timer = setInterval(tick, 2000);
  jobPollers.set(jobId, timer);
}
function stopJobPoller(jobId) {
  const timer = jobPollers.get(jobId);
  if (timer) { clearInterval(timer); jobPollers.delete(jobId); }
}

function handleStreamEvent(ev) {
  if (!ev || typeof ev !== "object") return;
  if (ev.type === "session") {
    if (ev.sessionId) {
      currentSessionId = ev.sessionId;
      renderCodeSessionList();
    }
  } else if (ev.type === "tool.update") {
    finalizeAssistantBubble();
    if (ev.part) {
      upsertToolPart(ev.part);
      const pn = ev.part.toolName || "";
      if (ev.part.status === "running") {
        if (pn === "edit" || pn === "write" || pn === "patch") showFileActivity(`Đang sửa ${ev.part.argsSummary || "file"}…`);
        else if (pn === "shell") showFileActivity(`Đang chạy: ${ev.part.argsSummary || ""}`);
        else if (pn === "browser_open") showFileActivity("Đang mở trình duyệt…");
      }
    }
  } else if (ev.type === "goal.review") {
    if (typeof updateGoalChip === "function") updateGoalChip({
      goal: ev.goal || "", status: ev.verdict === "achieved" ? "achieved" : "active",
      progress: ev.progress ?? null, criteria: ev.criteria || null,
      attempts: ev.attempt || 0, maxAttempts: ev.maxAttempts || null,
    });
  } else if (ev.type === "preview.available") {
    openPreview(ev.port, ev.url);
  } else if (ev.type === "approval.request") {
    finalizeAssistantBubble();
    createApprovalCard(ev, true, null);
  } else if (ev.type === "approval.resolved") {
    markApprovalResolved(ev.approvalId, ev.decision);
  } else if (ev.type === "question.request") {
    finalizeAssistantBubble();
    createQuestionCard(ev);
  } else if (ev.type === "question.resolved") {
    markQuestionResolved(ev.questionId, ev.answer || "");
  } else if (ev.type === "text.delta") {
    addAssistantDelta(ev.text || "");
  } else if (ev.type === "error" || ev.type === "tool.error") {
    finalizeAssistantBubble();
    appendErrorBubble(ev.message || "Đã xảy ra lỗi khi tạo phản hồi. Vui lòng thử lại sau ít phút.");
  } else if (ev.type === "done") {
    finalizeAssistantBubble();
    hideFileActivitySoon();
    if (ev.sessionId) currentSessionId = ev.sessionId;
    if (streamReloadSessions) streamReloadSessions();
    else loadSessions();
  }
}

/* Dừng lượt đang chạy (nếu có) rồi chờ giao diện giải phóng trạng thái.
   Dùng cho nút phiên mới / mở phiên khác: trước đây các nút này bị chặn im lặng
   khi đang streaming (kể cả lúc chờ duyệt) nên trông như bị đơ. */
async function stopStreaming() {
  if (!isStreaming) return;
  if (abortController) { try { abortController.abort(); } catch (e) {} }
  for (let i = 0; i < 100 && isStreaming; i++)
    await new Promise((r) => setTimeout(r, 50));
  if (isStreaming) { // luồng kẹt quá lâu: tự giải phóng để giao diện không đơ vĩnh viễn
    isStreaming = false;
    abortController = null;
    sendBtn.disabled = false;
    stopBtn.style.display = "none";
  }
}
