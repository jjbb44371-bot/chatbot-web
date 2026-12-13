"use strict";
/* ---------- Danh sách phiên (ngăn kéo đóng/mở được) ---------- */

function isSessionsOpen() {
  return workbenchView.classList.contains("sessions-open");
}
function setSessionsOpen(open, persist = true) {
  workbenchView.classList.toggle("sessions-open", open);
  workbenchView.classList.toggle("sessions-closed", !open);
  if (sessionsToggleBtn) {
    sessionsToggleBtn.textContent = open ? "✕ Đóng phiên" : "☰ Phiên làm việc";
    sessionsToggleBtn.setAttribute("aria-expanded", open ? "true" : "false");
  }
  if (persist) {
    try { localStorage.setItem("coding_sessions_open", open ? "1" : "0"); } catch (e) {}
  }
}
function closeSessionsOnMobile() {
  if (window.innerWidth <= 760) setSessionsOpen(false);
}
if (sessionsToggleBtn) sessionsToggleBtn.addEventListener("click", () => setSessionsOpen(!isSessionsOpen()));
if (sessionsBackdrop) sessionsBackdrop.addEventListener("click", () => setSessionsOpen(false));
(function initSessionsPane() {
  let initial;
  try {
    const stored = localStorage.getItem("coding_sessions_open");
    initial = stored != null ? stored === "1" : window.innerWidth > 760;
  } catch (e) {
    initial = window.innerWidth > 760;
  }
  setSessionsOpen(initial, false);
})();

function renderCodeSessionList() {
  sessionList.innerHTML = "";
  if (!sessionsCache.length) {
    const empty = document.createElement("div");
    empty.className = "s-meta";
    empty.textContent = "Chưa có phiên làm việc nào.";
    sessionList.appendChild(empty);
    if (currentSessionLabel) currentSessionLabel.textContent = "Chưa có phiên nào";
    return;
  }
  sessionsCache.forEach((s) => {
    const item = document.createElement("div");
    item.className = "session-item" + (s.id === currentSessionId ? " active" : "");
    const main = document.createElement("div");
    main.className = "s-main";
    const title = document.createElement("span");
    title.className = "s-title";
    title.textContent = s.title || "Phiên làm việc mới";
    const meta = document.createElement("span");
    meta.className = "s-meta";
    meta.textContent = [s.workspace, s.profile, s.mode].filter(Boolean).join(" · ");
    main.appendChild(title);
    main.appendChild(meta);
    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "session-del";
    delBtn.textContent = "×";
    delBtn.title = "Xoá phiên";
    delBtn.setAttribute("aria-label", "Xoá phiên này");
    delBtn.addEventListener("click", (event) => {
      event.stopPropagation();
      deleteSessionById(s.id);
    });
    item.appendChild(main);
    item.appendChild(delBtn);
    item.addEventListener("click", () => { openSession(s.id); closeSessionsOnMobile(); });
    sessionList.appendChild(item);
  });
  if (currentSessionLabel) {
    const active = sessionsCache.find((s) => s.id === currentSessionId);
    currentSessionLabel.textContent = active ? (active.title || "Phiên làm việc mới") : "Phiên mới";
  }
}
