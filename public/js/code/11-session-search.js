"use strict";
/* ---------- Tìm kiếm phiên (FTS5 qua /api/coding/search) ---------- */

let sessionSearchInput = null;
let sessionSearchResults = null;
let sessionSearchTimer = null;
let sessionSearchSeq = 0;

function hideSessionSearchResults() {
  if (!sessionSearchResults) return;
  sessionSearchResults.innerHTML = "";
  sessionSearchResults.style.display = "none";
}

function renderSessionSearchResults(results) {
  if (!sessionSearchResults) return;
  sessionSearchResults.innerHTML = "";
  if (!results.length) {
    const empty = document.createElement("div");
    empty.className = "s-meta";
    empty.textContent = "Không tìm thấy phiên phù hợp.";
    sessionSearchResults.appendChild(empty);
    sessionSearchResults.style.display = "";
    return;
  }
  results.forEach((r) => {
    const item = document.createElement("div");
    item.className = "session-item";
    const main = document.createElement("div");
    main.className = "s-main";
    const title = document.createElement("span");
    title.className = "s-title";
    title.textContent = r.title || "Phiên làm việc mới";
    const snippet = document.createElement("span");
    snippet.className = "s-meta";
    snippet.textContent = String(r.snippet || "").replace(/<<|>>/g, "");
    main.appendChild(title);
    main.appendChild(snippet);
    item.appendChild(main);
    item.addEventListener("click", () => { openSession(r.sessionId); closeSessionsOnMobile(); });
    sessionSearchResults.appendChild(item);
  });
  sessionSearchResults.style.display = "";
}

async function runSessionSearch(q) {
  const seq = ++sessionSearchSeq;
  if (!q || q.length < 2) { hideSessionSearchResults(); return; }
  try {
    const res = await fetch("/api/coding/search?q=" + encodeURIComponent(q), {
      headers: { Authorization: "Bearer " + token },
    });
    if (seq !== sessionSearchSeq) return;
    if (!res.ok) { hideSessionSearchResults(); return; }
    const data = await res.json().catch(() => ({}));
    if (seq !== sessionSearchSeq) return;
    renderSessionSearchResults(Array.isArray(data.results) ? data.results : []);
  } catch (e) {
    if (seq === sessionSearchSeq) hideSessionSearchResults();
  }
}

(function initSessionSearch() {
  const pane = document.querySelector(".sessions-pane");
  if (!pane || !sessionList) return;
  let input = document.getElementById("sessionSearchInput");
  if (!input) {
    input = document.createElement("input");
    input.type = "text";
    input.id = "sessionSearchInput";
    input.placeholder = "Tìm trong các phiên…";
    input.className = "mp-search";
    input.setAttribute("aria-label", "Tìm trong các phiên");
    pane.insertBefore(input, sessionList);
  }
  let results = document.getElementById("sessionSearchResults");
  if (!results) {
    results = document.createElement("div");
    results.id = "sessionSearchResults";
    results.className = "session-list";
    results.style.display = "none";
    pane.insertBefore(results, sessionList);
  }
  sessionSearchInput = input;
  sessionSearchResults = results;
  input.addEventListener("input", () => {
    if (sessionSearchTimer) clearTimeout(sessionSearchTimer);
    const q = input.value.trim();
    if (q.length < 2) {
      sessionSearchSeq++;
      hideSessionSearchResults();
      return;
    }
    sessionSearchSeq++;
    sessionSearchTimer = setTimeout(() => runSessionSearch(q), 300);
  });
})();

async function loadSessions() {
  if (!token) return;
  try {
    const res = await fetch("/api/coding/sessions", {
      headers: { Authorization: "Bearer " + token },
    });
    if (res.status === 401) { expireAuth(); return; }
    if (!res.ok) throw new Error("sessions failed");
    const data = await res.json().catch(() => ({}));
    sessionsCache = Array.isArray(data.sessions) ? data.sessions : (Array.isArray(data) ? data : []);
    renderCodeSessionList();
  } catch (e) {
    setCodeStatus("Không tải được danh sách phiên. Vui lòng thử lại sau ít phút.");
  }
}

async function deleteSessionById(id) {
  if (!id) return;
  await stopStreaming();
  try {
    const res = await fetch("/api/coding/sessions/" + encodeURIComponent(id), {
      method: "DELETE",
      headers: { Authorization: "Bearer " + token },
    });
    if (res.status === 401) { expireAuth(); return; }
    if (!res.ok) throw new Error("delete failed");
    if (id === currentSessionId) {
      currentSessionId = null;
      resetTimelineState();
    }
    await loadSessions();
  } catch (e) {
    setCodeStatus("Không xoá được phiên này. Vui lòng thử lại sau ít phút.");
  }
}

function applySessionToControls(session) {
  if (!session) return;
  if (session.workspace) workspaceInput.value = session.workspace;
  if (VALID_PROFILES.includes(session.profile)) profileSelect.value = session.profile;
  if (VALID_MODES.includes(session.mode)) modeSelect.value = session.mode;
  if (session.model && [...modelSelect.options].some((o) => o.value === session.model))
    modelSelect.value = session.model;
    updateModelPickerLabel();
  syncModeWarning();
  codeSaveSettings();
}
