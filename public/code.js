"use strict";
/* Giao diện Coding Agent: một trang HTML riêng (/code.html) trong cùng ứng dụng chatbot,
   đăng nhập dùng chung tài khoản (localStorage cùng origin), gửi nhiệm vụ qua SSE tới /api/coding/*. */

const $ = (id) => document.getElementById(id);

const loginView = $("loginView");
const workbenchView = $("workbenchView");
const loginForm = $("loginForm");
const loginUsername = $("loginUsername");
const loginPassword = $("loginPassword");
const loginError = $("loginError");
const loginSubmit = $("loginSubmit");
const workspaceInput = $("workspaceInput");
const profileSelect = $("profileSelect");
const modeSelect = $("modeSelect");
const modeWarning = $("modeWarning");
const modelSelect = $("modelSelect");
const sessionList = $("sessionList");
const newSessionBtn = $("newSessionBtn");
const sessionsToggleBtn = $("sessionsToggleBtn");
const sessionsBackdrop = $("sessionsBackdrop");
const currentSessionLabel = $("currentSessionLabel");
const fileActivityBar = $("fileActivityBar");
const fileActivityText = $("fileActivityText");
const previewPanel = $("previewPanel");
const previewFrame = $("previewFrame");
const previewUrlLabel = $("previewUrlLabel");
const previewPickBtn = $("previewPickBtn");
const previewRefreshBtn = $("previewRefreshBtn");
const previewOpenBtn = $("previewOpenBtn");
const previewCloseBtn = $("previewCloseBtn");
const previewCommentBar = $("previewCommentBar");
const previewPickedChip = $("previewPickedChip");
const previewCommentInput = $("previewCommentInput");
const previewSendBtn = $("previewSendBtn");
const previewCancelPickBtn = $("previewCancelPickBtn");
const timeline = $("timeline");
const commandPalette = $("commandPalette");
const filePalette = $("filePalette");
const modelPickerBtn = $("modelPickerBtn");
const modelPickerLabel = $("modelPickerLabel");
const modelPickerPanel = $("modelPickerPanel");
const modelPickerList = $("modelPickerList");
const modelSearch = $("modelSearch");
const modelPickerWrap = $("modelPickerWrap");
const openCommandsBtn = $("openCommandsBtn");
const composerForm = $("composerForm");
const taskInput = $("taskInput");
const sendBtn = $("sendBtn");
const stopBtn = $("stopBtn");
const userChip = $("userChip");
const logoutBtn = $("logoutBtn");
const backToChat = $("backToChat");
const chatLinkForRegister = $("chatLinkForRegister");
const statusText = $("statusText");

backToChat.href = "/";
chatLinkForRegister.href = "/";

let token = "";
try { token = localStorage.getItem("nvchat_authToken") || ""; } catch (e) {}
let currentUser = null;
try {
  const rawUser = localStorage.getItem("nvchat_currentUser");
  if (rawUser) currentUser = parseStoredUser(rawUser);
} catch (e) {}

let currentSessionId = null;
let sessionsCache = [];
let customCommands = [];
let paletteItems = [];
let recentModels = [];
let favModels = [];
try { recentModels = JSON.parse(localStorage.getItem("coding_recent_models") || "[]"); } catch (e) { recentModels = []; }
try { favModels = JSON.parse(localStorage.getItem("coding_fav_models") || "[]"); } catch (e) { favModels = []; }
if (!Array.isArray(recentModels)) recentModels = [];
if (!Array.isArray(favModels)) favModels = [];
let workspaceFiles = [];
let workspaceFilesFor = "";
let fileItems = [];
let fileIndex = 0;
let paletteIndex = 0;
let savedModel = "";
let isStreaming = false;
let abortController = null;
let assistantBubble = null;
let streamReloadSessions = null;
const toolCards = new Map();
const approvalCards = new Map();
const questionCards = new Map();
const jobPollers = new Map();

/* ---------- Tiện ích chung ---------- */

function parseStoredUser(raw) {
  if (!raw) return null;
  try {
    const p = JSON.parse(raw);
    if (p && typeof p === "object") return p;
    if (typeof p === "string") return { username: p };
  } catch (e) {}
  return { username: raw };
}

function storeUser(user) {
  try {
    localStorage.setItem("nvchat_currentUser", typeof user === "string" ? user : JSON.stringify(user));
  } catch (e) {}
}

function clearAuth() {
  token = "";
  currentUser = null;
  try {
    localStorage.removeItem("nvchat_authToken");
    localStorage.removeItem("nvchat_currentUser");
  } catch (e) {}
}

function setStatus(text) {
  if (statusText) statusText.textContent = text;
}

function scrollTimeline() {
  timeline.scrollTop = timeline.scrollHeight;
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function friendlyHttpError(status) {
  if (status === 400) return "Không gửi được nhiệm vụ. Vui lòng kiểm tra lại thư mục workspace và model rồi thử lại.";
  if (status === 429 || status === 503) return "Hệ thống đang bận. Vui lòng thử lại sau ít phút.";
  return "Đã xảy ra lỗi khi tạo phản hồi. Vui lòng thử lại sau ít phút.";
}

/* ---------- Hiển thị khung đăng nhập / bàn làm việc ---------- */

function showLoginView() {
  workbenchView.style.display = "none";
  loginView.style.display = "";
  userChip.style.display = "none";
  logoutBtn.style.display = "none";
  setStatus("Chưa đăng nhập");
}

function showWorkbenchView() {
  loginView.style.display = "none";
  workbenchView.style.display = "";
  userChip.style.display = "";
  logoutBtn.style.display = "";
  userChip.textContent = (currentUser && currentUser.username) || "";
  setStatus("Sẵn sàng");
}

function enterWorkbench(user) {
  if (typeof user === "string") currentUser = { username: user };
  else if (user && typeof user === "object") currentUser = user;
  if (currentUser && currentUser.username) storeUser(currentUser);
  showWorkbenchView();
  loadModels();
  loadSessions();
  loadCustomCommands();
}

function expireAuth() {
  clearAuth();
  sessionsCache = [];
  resetTimelineState();
  sessionList.innerHTML = "";
  showLoginView();
}

function showLoginError(message) {
  loginError.textContent = message;
  loginError.style.display = "";
}

function hideLoginError() {
  loginError.textContent = "";
  loginError.style.display = "none";
}

/* ---------- Cài đặt workspace/profile/mode/model ---------- */

const DEFAULT_WORKSPACE = "workspace/sample-app";
const VALID_PROFILES = ["build", "plan", "explore"];
const VALID_MODES = ["ask", "auto", "accept"];

function loadSettings() {
  let settings = {};
  try {
    const raw = localStorage.getItem("coding_settings");
    if (raw) settings = JSON.parse(raw) || {};
  } catch (e) { settings = {}; }
  if (typeof settings.workspace === "string" && settings.workspace.trim())
    workspaceInput.value = settings.workspace;
  if (VALID_PROFILES.includes(settings.profile)) profileSelect.value = settings.profile;
  if (VALID_MODES.includes(settings.mode)) modeSelect.value = settings.mode;
  savedModel = typeof settings.model === "string" ? settings.model : "";
}

function saveSettings() {
  try {
    localStorage.setItem("coding_settings", JSON.stringify({
      workspace: workspaceInput.value.trim() || DEFAULT_WORKSPACE,
      profile: profileSelect.value || "build",
      mode: modeSelect.value || "ask",
      model: modelSelect.value || "",
    }));
  } catch (e) {}
}

function syncModeWarning() {
  modeWarning.style.display = modeSelect.value === "accept" ? "" : "none";
}

[workspaceInput, profileSelect, modeSelect, modelSelect].forEach((el) => {
  el.addEventListener("change", () => { saveSettings(); syncModeWarning(); });
});
workspaceInput.addEventListener("input", () => saveSettings());

/* ---------- Đăng nhập / đăng xuất ---------- */

async function handleLoginSubmit(event) {
  event.preventDefault();
  hideLoginError();
  const username = loginUsername.value.trim();
  const password = loginPassword.value;

  if (!username || !password) {
    showLoginError("Vui lòng nhập tên đăng nhập và mật khẩu.");
    return;
  }
  if (!/^[A-Za-z0-9_.-]{3,32}$/.test(username)) {
    showLoginError("Tên đăng nhập phải có 3–32 ký tự, chỉ gồm chữ, số và dấu . _ -.");
    loginUsername.focus();
    return;
  }
  if (password.length < 8) {
    showLoginError("Mật khẩu phải có từ 8 ký tự.");
    loginPassword.focus();
    return;
  }
  if (password.toLowerCase() === username.toLowerCase()) {
    showLoginError("Mật khẩu không được trùng với tên đăng nhập.");
    loginPassword.focus();
    return;
  }

  loginSubmit.disabled = true;
  loginSubmit.textContent = "Đang đăng nhập…";
  try {
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.token) {
      token = data.token;
      try { localStorage.setItem("nvchat_authToken", token); } catch (e) {}
      currentUser = data.user || { username };
      storeUser(currentUser);
      loginPassword.value = "";
      enterWorkbench(currentUser);
      return;
    }
    if (res.status === 401) showLoginError("Tên đăng nhập hoặc mật khẩu không đúng.");
    else if (res.status === 429) showLoginError("Bạn đã thử đăng nhập nhiều lần. Vui lòng đợi ít phút rồi thử lại.");
    else showLoginError("Không đăng nhập được lúc này. Vui lòng thử lại sau ít phút.");
    loginPassword.focus();
  } catch (e) {
    showLoginError("Không kết nối được máy chủ. Vui lòng kiểm tra lại đường truyền rồi thử lại.");
  } finally {
    loginSubmit.disabled = false;
    loginSubmit.textContent = "Đăng nhập";
  }
}

async function handleLogout() {
  if (abortController) { try { abortController.abort(); } catch (e) {} }
  if (token) {
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        headers: { Authorization: "Bearer " + token },
      });
    } catch (e) { /* bỏ qua lỗi khi đăng xuất */ }
  }
  clearAuth();
  sessionsCache = [];
  resetTimelineState();
  sessionList.innerHTML = "";
  loginPassword.value = "";
  hideLoginError();
  showLoginView();
}

loginForm.addEventListener("submit", handleLoginSubmit);
logoutBtn.addEventListener("click", handleLogout);

/* ---------- Markdown tối giản + diff ---------- */

function renderInline(escaped) {
  const codes = [];
  let s = escaped.replace(/`([^`\n]+)`/g, (match, code) => {
    codes.push(code);
    return "\u0001" + (codes.length - 1) + "\u0002";
  });
  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  s = s.replace(
    /\[([^\]]+)\]\((https?:\/\/[^\s)]+|\/[^\s)]*|#[^\s)]*)\)/g,
    '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>'
  );
  s = s.replace(/\u0001(\d+)\u0002/g, (match, idx) => "<code>" + codes[Number(idx)] + "</code>");
  return s;
}

function renderMarkdown(text) {
  const lines = String(text || "").replace(/\r\n?/g, "\n").split("\n");
  const inline = (raw) => renderInline(escapeHtml(raw));
  let html = "";
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.trim().startsWith("```")) {
      const buf = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) { buf.push(lines[i]); i++; }
      if (i < lines.length) i++;
      html += "<pre><code>" + escapeHtml(buf.join("\n")) + "</code></pre>";
      continue;
    }
    if (!line.trim()) { i++; continue; }
    const heading = line.match(/^(#{1,6})\s+(.*)$/);
    if (heading) {
      const level = heading[1].length;
      html += "<h" + level + ">" + inline(heading[2].trim()) + "</h" + level + ">";
      i++;
      continue;
    }
    if (/^\s*[-*]\s+/.test(line)) {
      html += "<ul>";
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        html += "<li>" + inline(lines[i].replace(/^\s*[-*]\s+/, "")) + "</li>";
        i++;
      }
      html += "</ul>";
      continue;
    }
    if (/^\s*\d+[.)]\s+/.test(line)) {
      html += "<ol>";
      while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) {
        html += "<li>" + inline(lines[i].replace(/^\s*\d+[.)]\s+/, "")) + "</li>";
        i++;
      }
      html += "</ol>";
      continue;
    }
    const buf = [line];
    i++;
    while (
      i < lines.length && lines[i].trim() &&
      !lines[i].trim().startsWith("```") &&
      !/^(#{1,6})\s+/.test(lines[i]) &&
      !/^\s*[-*]\s+/.test(lines[i]) &&
      !/^\s*\d+[.)]\s+/.test(lines[i])
    ) { buf.push(lines[i]); i++; }
    html += "<p>" + buf.map(inline).join("<br>") + "</p>";
  }
  return html;
}

function renderDiffInto(container, diff) {
  container.innerHTML = "";
  String(diff || "").split("\n").forEach((line) => {
    const row = document.createElement("div");
    row.className = "diff-line " + (line.startsWith("+") ? "diff-add" : line.startsWith("-") ? "diff-del" : "diff-ctx");
    row.textContent = line;
    container.appendChild(row);
  });
}

function buildDiffBox(diff) {
  const box = document.createElement("div");
  box.className = "diff-box";
  renderDiffInto(box, diff);
  return box;
}

/* ---------- Bong bóng tin nhắn ---------- */

function createBubbleRow(role) {
  const row = document.createElement("div");
  row.className = role === "user" ? "msg-row user" : "msg-row";
  const avatar = document.createElement("div");
  avatar.className = "avatar";
  avatar.textContent = role === "user" ? "Bạn" : "AI";
  const bubble = document.createElement("div");
  bubble.className = "bubble";
  row.appendChild(avatar);
  row.appendChild(bubble);
  timeline.appendChild(row);
  return { row, bubble };
}

function appendUserBubble(text) {
  const parts = createBubbleRow("user");
  parts.bubble.innerHTML = escapeHtml(String(text)).replace(/\r\n?/g, "\n").replace(/\n/g, "<br>");
  scrollTimeline();
}

function appendAssistantText(text) {
  const parts = createBubbleRow("assistant");
  parts.bubble.innerHTML = renderMarkdown(String(text || ""));
  scrollTimeline();
}

function appendErrorBubble(message) {
  const parts = createBubbleRow("assistant");
  parts.row.className = "msg-row msg error";
  parts.row.querySelector(".avatar").textContent = "!";
  parts.bubble.innerHTML = escapeHtml(String(message)).replace(/\r\n?/g, "\n").replace(/\n/g, "<br>");
  scrollTimeline();
}

function showTypingIndicator() {
  if (assistantBubble) return;
  const parts = createBubbleRow("assistant");
  parts.bubble.innerHTML = '<span class="typing"><i></i><i></i><i></i></span>';
  assistantBubble = { row: parts.row, bubble: parts.bubble, text: "" };
  scrollTimeline();
}

function addAssistantDelta(text) {
  if (!text) return;
  if (!assistantBubble) showTypingIndicator();
  assistantBubble.text += text;
  assistantBubble.bubble.innerHTML = renderMarkdown(assistantBubble.text);
  scrollTimeline();
}

function finalizeAssistantBubble() {
  if (!assistantBubble) return;
  if (!assistantBubble.text.trim()) assistantBubble.row.remove();
  assistantBubble = null;
}

function resetTimelineState() {
  timeline.innerHTML = "";
  toolCards.clear();
  approvalCards.clear();
  assistantBubble = null;
  hideFileActivity();
  closePreview();
}

/* ---------- Thẻ công cụ ---------- */

const TOOL_STATUS_LABELS = { running: "Đang chạy", completed: "Hoàn thành", error: "Lỗi" };

function createToolCardRefs() {
  const card = document.createElement("div");
  card.className = "tool-card";
  const head = document.createElement("div");
  head.className = "tool-head";
  const nameEl = document.createElement("span");
  nameEl.className = "tool-name";
  const statusEl = document.createElement("span");
  statusEl.className = "tool-status running";
  head.appendChild(nameEl);
  head.appendChild(statusEl);
  const argsEl = document.createElement("div");
  argsEl.className = "tool-args";
  argsEl.style.display = "none";
  const outputEl = document.createElement("pre");
  outputEl.className = "tool-output";
  outputEl.style.display = "none";
  const diffBox = document.createElement("div");
  diffBox.className = "diff-box";
  diffBox.style.display = "none";
  card.appendChild(head);
  card.appendChild(argsEl);
  card.appendChild(outputEl);
  card.appendChild(diffBox);
  timeline.appendChild(card);
  return { card, nameEl, statusEl, argsEl, outputEl, diffBox };
}

function upsertToolPart(part) {
  if (!part || typeof part !== "object") return null;
  const key = part.id || ("tool_" + Math.random().toString(36).slice(2));
  let refs = toolCards.get(key);
  if (!refs) {
    refs = createToolCardRefs();
    toolCards.set(key, refs);
  }
  const status = ["running", "completed", "error"].includes(part.status) ? part.status : "running";
  refs.nameEl.textContent = part.toolName || "Công cụ";
  refs.statusEl.className = "tool-status " + status;
  refs.statusEl.textContent = TOOL_STATUS_LABELS[status] || status;
  if (part.argsSummary) {
    refs.argsEl.textContent = String(part.argsSummary);
    refs.argsEl.style.display = "";
  }
  if (part.output != null && String(part.output) !== "") {
    refs.outputEl.textContent = String(part.output);
    refs.outputEl.style.display = "";
  }
  if (part.diff) {
    renderDiffInto(refs.diffBox, part.diff);
    refs.diffBox.style.display = "";
  }
  if (part.jobId) ensureJobPoller(part.jobId, refs);
  scrollTimeline();
  return refs;
}

/* ---------- Thẻ duyệt thao tác ---------- */

function applyResolvedToRefs(refs, decision) {
  if (!refs || refs.resolvedDecision === decision) return;
  refs.resolvedDecision = decision;
  refs.resolvedEl.textContent = decision === "deny" ? "Đã từ chối" : "Đã duyệt";
  refs.resolvedEl.className = "approval-resolved" + (decision === "deny" ? " denied" : "");
  refs.resolvedEl.style.display = "";
  if (refs.pendingEl) refs.pendingEl.style.display = "none";
  if (refs.allowBtn) refs.allowBtn.disabled = true;
  if (refs.denyBtn) refs.denyBtn.disabled = true;
}

function markApprovalResolved(approvalId, decision) {
  if (!approvalId || !decision) return;
  const refs = approvalCards.get(approvalId);
  if (refs) applyResolvedToRefs(refs, decision);
  else createApprovalCard({ approvalId }, false, decision);
}

async function decideApproval(approvalId, decision, refs) {
  if (refs.allowBtn) refs.allowBtn.disabled = true;
  if (refs.denyBtn) refs.denyBtn.disabled = true;
  try {
    const res = await fetch("/api/coding/approvals/" + encodeURIComponent(approvalId), {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
      body: JSON.stringify({ decision }),
    });
    if (res.status === 401) { expireAuth(); return; }
    if (!res.ok) throw new Error("approval failed");
    applyResolvedToRefs(refs, decision);
  } catch (e) {
    if (refs.allowBtn) refs.allowBtn.disabled = false;
    if (refs.denyBtn) refs.denyBtn.disabled = false;
    refs.resolvedEl.textContent = "Không gửi được quyết định. Vui lòng thử lại.";
    refs.resolvedEl.className = "approval-resolved denied";
    refs.resolvedEl.style.display = "";
  }
}

function createApprovalCard(req, interactive, knownDecision) {
  const approvalId = (req && req.approvalId) || "";
  const card = document.createElement("div");
  card.className = "approval-card";

  const titleEl = document.createElement("div");
  titleEl.className = "approval-title";
  titleEl.textContent = req && req.toolName ? "Cần duyệt thao tác: " + req.toolName : "Cần duyệt thao tác";
  card.appendChild(titleEl);

  if (req && req.reason) {
    const reasonEl = document.createElement("div");
    reasonEl.className = "approval-reason";
    reasonEl.textContent = String(req.reason);
    card.appendChild(reasonEl);
  }
  if (req && req.argsSummary && req.argsSummary !== req.command) {
    const argsEl = document.createElement("div");
    argsEl.className = "tool-args";
    argsEl.textContent = String(req.argsSummary);
    card.appendChild(argsEl);
  }
  if (req && req.command) {
    const cmdEl = document.createElement("pre");
    cmdEl.className = "cmd";
    cmdEl.textContent = String(req.command);
    card.appendChild(cmdEl);
  }
  if (req && req.diff) card.appendChild(buildDiffBox(req.diff));

  let allowBtn = null;
  let denyBtn = null;
  const actionsEl = document.createElement("div");
  actionsEl.className = "approval-actions";
  if (interactive && approvalId) {
    allowBtn = document.createElement("button");
    allowBtn.type = "button";
    allowBtn.className = "btn btn-primary btn-sm";
    allowBtn.textContent = "Duyệt";
    denyBtn = document.createElement("button");
    denyBtn.type = "button";
    denyBtn.className = "btn btn-danger btn-sm";
    denyBtn.textContent = "Từ chối";
    actionsEl.appendChild(allowBtn);
    actionsEl.appendChild(denyBtn);
    card.appendChild(actionsEl);
  }

  const pendingEl = document.createElement("div");
  pendingEl.className = "approval-reason";
  pendingEl.textContent = "Đang chờ duyệt.";
  pendingEl.style.display = !interactive && !knownDecision ? "" : "none";
  card.appendChild(pendingEl);

  const resolvedEl = document.createElement("div");
  resolvedEl.className = "approval-resolved";
  resolvedEl.style.display = "none";
  card.appendChild(resolvedEl);

  timeline.appendChild(card);
  const refs = { card, actionsEl, allowBtn, denyBtn, pendingEl, resolvedEl, resolvedDecision: null };
  if (approvalId) approvalCards.set(approvalId, refs);

  if (interactive && allowBtn && denyBtn) {
    allowBtn.addEventListener("click", () => decideApproval(approvalId, "allow", refs));
    denyBtn.addEventListener("click", () => decideApproval(approvalId, "deny", refs));
  }
  if (knownDecision) applyResolvedToRefs(refs, knownDecision);
  scrollTimeline();
  return refs;
}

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

function renderSessionList() {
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
    renderSessionList();
  } catch (e) {
    setStatus("Không tải được danh sách phiên. Vui lòng thử lại sau ít phút.");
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
    setStatus("Không xoá được phiên này. Vui lòng thử lại sau ít phút.");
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
  saveSettings();
}

/* ---------- Thanh hoạt động ngang + bảng xem trước (kiểu Bolt) ---------- */

let activityHideTimer = null;
function showFileActivity(text) {
  if (!fileActivityBar || !fileActivityText) return;
  if (activityHideTimer) { clearTimeout(activityHideTimer); activityHideTimer = null; }
  fileActivityText.textContent = text;
  fileActivityBar.style.display = "";
}
function hideFileActivity() {
  if (activityHideTimer) { clearTimeout(activityHideTimer); activityHideTimer = null; }
  if (fileActivityBar) fileActivityBar.style.display = "none";
}
function hideFileActivitySoon() {
  if (activityHideTimer) clearTimeout(activityHideTimer);
  activityHideTimer = setTimeout(() => { if (fileActivityBar) fileActivityBar.style.display = "none"; }, 3000);
}

let currentPreviewPort = null;
let previewPickMode = false;
let pickedElement = null;
function proxyPreviewUrl(port) {
  return "/api/coding/preview/" + port + "/";
}
function openPreview(port, url) {
  if (!port || !previewPanel || !previewFrame) return;
  currentPreviewPort = Number(port);
  previewPanel.style.display = "";
  if (previewUrlLabel) previewUrlLabel.textContent = url || ("http://127.0.0.1:" + port + "/");
  if (previewOpenBtn) previewOpenBtn.href = "http://127.0.0.1:" + port + "/";
  const src = proxyPreviewUrl(port);
  if (previewFrame.getAttribute("src") !== src) previewFrame.src = src;
}
function setPreviewPickMode(on) {
  previewPickMode = on;
  if (previewPickBtn) {
    previewPickBtn.classList.toggle("preview-pick-on", on);
    previewPickBtn.textContent = on ? "Đang chọn… (bấm để tắt)" : "Chọn phần tử";
  }
  try { previewFrame?.contentWindow?.postMessage({ type: "coding-picker-mode", enabled: on }, location.origin); } catch (e) {}
}
function describePickedElement(el) {
  const idPart = el.id ? "#" + el.id : "";
  const cls = el.classes ? "." + String(el.classes).split(" ").filter(Boolean).join(".") : "";
  const txt = el.text ? ` "${el.text}"` : "";
  return `<${el.tag || "?"}${idPart}${cls}>${txt}`;
}
function hidePreviewComment() {
  if (previewCommentBar) previewCommentBar.style.display = "none";
  pickedElement = null;
  if (previewCommentInput) previewCommentInput.value = "";
}
function closePreview() {
  if (previewPanel) previewPanel.style.display = "none";
  currentPreviewPort = null;
  previewPickMode = false;
  hidePreviewComment();
}
function sendPickedComment() {
  if (!pickedElement) return;
  const comment = previewCommentInput.value.trim();
  const msg = `Trong bản xem trước của ứng dụng (cổng ${currentPreviewPort}), phần tử được chọn là: ${describePickedElement(pickedElement)} (selector: ${pickedElement.selector}).\nNhận xét của tôi: ${comment || "(không có ghi chú thêm)"}\nHãy sửa đúng phần tử này trong mã nguồn rồi chạy lại kiểm tra và báo cáo.`;
  hidePreviewComment();
  setPreviewPickMode(false);
  sendTask(msg);
}
if (previewPickBtn) previewPickBtn.addEventListener("click", () => setPreviewPickMode(!previewPickMode));
if (previewRefreshBtn) previewRefreshBtn.addEventListener("click", () => {
  try {
    if (previewFrame?.contentWindow) previewFrame.contentWindow.location.reload();
    else if (currentPreviewPort) previewFrame.src = proxyPreviewUrl(currentPreviewPort);
  } catch (e) {
    if (currentPreviewPort) previewFrame.src = proxyPreviewUrl(currentPreviewPort);
  }
});
if (previewCloseBtn) previewCloseBtn.addEventListener("click", closePreview);
if (previewCancelPickBtn) previewCancelPickBtn.addEventListener("click", () => { hidePreviewComment(); setPreviewPickMode(false); });
if (previewSendBtn) previewSendBtn.addEventListener("click", sendPickedComment);
if (previewCommentInput) previewCommentInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") { e.preventDefault(); sendPickedComment(); }
});
window.addEventListener("message", (e) => {
  if (e.origin !== location.origin) return;
  const d = e.data;
  if (!d || d.type !== "coding-element-pick" || !d.element) return;
  pickedElement = d.element;
  if (previewPickedChip) previewPickedChip.textContent = describePickedElement(d.element);
  if (previewCommentBar) previewCommentBar.style.display = "";
  if (previewCommentInput) previewCommentInput.focus();
});

function renderSessionEvents(events) {
  resetTimelineState();
  // Chỉ dựng lại phần sau mốc xoá ngữ cảnh/tóm tắt gần nhất (summary hiện thành bong bóng tóm tắt).
  let startIdx = 0, summaryText = null;
  (events || []).forEach((e, i) => {
    if (e && e.kind === "context_marker" && e.payload?.kind === "clear") { startIdx = i + 1; summaryText = null; }
    if (e && e.kind === "context_summary") { startIdx = i + 1; summaryText = e.payload?.summary || null; }
  });
  if (summaryText) appendAssistantText("Ngữ cảnh trước đó đã được tóm tắt:\n" + summaryText);
  events = (events || []).slice(startIdx);
  const lastToolById = new Map();
  const resolvedByApproval = new Map();
  events.forEach((ev) => {
    if (!ev || typeof ev !== "object") return;
    if (ev.kind === "tool" && ev.payload && ev.payload.id) lastToolById.set(ev.payload.id, ev.payload);
    if (ev.kind === "approval" && ev.payload && ev.payload.approvalId && ev.payload.decision)
      resolvedByApproval.set(ev.payload.approvalId, ev.payload.decision);
  });
  const seenTools = new Set();
  events.forEach((ev) => {
    if (!ev || typeof ev !== "object") return;
    if (ev.kind === "text") {
      const content = String(ev.content || "");
      if (!content.trim()) return;
      if (ev.role === "user") appendUserBubble(content);
      else appendAssistantText(content);
    } else if (ev.kind === "tool") {
      const part = ev.payload;
      if (!part) return;
      if (part.id) {
        if (seenTools.has(part.id)) return;
        seenTools.add(part.id);
        upsertToolPart(lastToolById.get(part.id) || part);
      } else {
        upsertToolPart(part);
      }
    } else if (ev.kind === "question") {
      const p = ev.payload || {};
      const q = String(p.question || "");
      const a = String(p.answer || "");
      if (q) appendAssistantText(`**Agent đã hỏi:** ${q}${a ? `\n\n**Bạn trả lời:** ${a}` : ""}`);
    } else if (ev.kind === "preview") {
      const pp = ev.payload || {};
      if (pp.port) openPreview(pp.port, pp.url);
    } else if (ev.kind === "approval") {
      const p = ev.payload || {};
      if (p.decision && !p.toolName) {
        if (approvalCards.has(p.approvalId)) markApprovalResolved(p.approvalId, p.decision);
        else createApprovalCard({ approvalId: p.approvalId }, false, p.decision);
      } else {
        const decision = p.decision || resolvedByApproval.get(p.approvalId) || null;
        createApprovalCard(p, false, decision);
      }
    }
  });
  scrollTimeline();
}

async function openSession(id) {
  if (!id) return;
  await stopStreaming();
  try {
    const res = await fetch("/api/coding/sessions/" + encodeURIComponent(id), {
      headers: { Authorization: "Bearer " + token },
    });
    if (res.status === 401) { expireAuth(); return; }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      appendErrorBubble("Không mở được phiên làm việc này. Vui lòng thử lại.");
      return;
    }
    currentSessionId = id;
    applySessionToControls(data.session || null);
    renderSessionEvents(Array.isArray(data.events) ? data.events : []);
    renderSessionList();
    setStatus("Sẵn sàng");
  } catch (e) {
    appendErrorBubble("Không kết nối được máy chủ. Vui lòng kiểm tra lại đường truyền rồi thử lại.");
  }
}

newSessionBtn.addEventListener("click", async () => {
  await stopStreaming();
  currentSessionId = null;
  resetTimelineState();
  renderSessionList();
  closeSessionsOnMobile();
  setStatus("Sẵn sàng");
  taskInput.focus();
});

/* ---------- Danh sách model ---------- */


/* ---------- Model picker (tìm kiếm / gần đây / yêu thích) ---------- */
function updateModelPickerLabel() {
  if (!modelPickerLabel || !modelSelect) return;
  modelPickerLabel.textContent = modelSelect.value === "auto" ? "Tự động (Auto)" : (modelSelect.value || "Chưa có model khả dụng");
}
function persistModelLists() {
  try {
    localStorage.setItem("coding_recent_models", JSON.stringify(recentModels.slice(0, 8)));
    localStorage.setItem("coding_fav_models", JSON.stringify(favModels));
  } catch (e) {}
}
function pickModel(id) {
  if (!id) return;
  modelSelect.value = id;
  modelSelect.dispatchEvent(new Event("change", { bubbles: true }));
  recentModels = [id, ...recentModels.filter((m) => m !== id)].slice(0, 8);
  persistModelLists();
  updateModelPickerLabel();
  renderModelPickerList(modelSearch ? modelSearch.value.trim().toLowerCase() : "");
}
function renderModelPickerList(filter) {
  if (!modelPickerList) return;
  const ids = [...modelSelect.options].map((o) => o.value).filter(Boolean);
  const q = String(filter || "").trim().toLowerCase();
  const match = (id) => !q || id.toLowerCase().includes(q);
  modelPickerList.innerHTML = "";
  const addSection = (title, list) => {
    const shown = list.filter(match);
    if (!shown.length) return;
    const h = document.createElement("div");
    h.className = "mp-section";
    h.textContent = title;
    modelPickerList.appendChild(h);
    for (const id of shown) {
      const row = document.createElement("button");
      row.type = "button";
      row.className = "mp-item";
      const check = document.createElement("span");
      check.className = "mp-check";
      check.textContent = modelSelect.value === id ? "✓" : "";
      const name = document.createElement("span");
      name.className = "mp-name";
      name.textContent = id === "auto" ? "Tự động (Auto)" : id;
      const fav = document.createElement("button");
      fav.type = "button";
      fav.className = "mp-fav" + (favModels.includes(id) ? " on" : "");
      fav.textContent = favModels.includes(id) ? "★" : "☆";
      fav.title = "Yêu thích";
      fav.addEventListener("click", (ev) => {
        ev.stopPropagation();
        favModels = favModels.includes(id) ? favModels.filter((m) => m !== id) : [...favModels, id];
        persistModelLists();
        renderModelPickerList(modelSearch.value.trim().toLowerCase());
      });
      row.append(check, name, fav);
      row.addEventListener("click", () => pickModel(id));
      modelPickerList.appendChild(row);
    }
  };
  addSection("Gần đây", recentModels.filter((id) => ids.includes(id)));
  addSection("Yêu thích", favModels.filter((id) => ids.includes(id)));
  addSection(q ? "Kết quả tìm kiếm" : "Tất cả model", ids);
  if (![...modelPickerList.children].length) {
    const empty = document.createElement("div");
    empty.className = "mp-empty";
    empty.textContent = ids.length ? "Không tìm thấy model phù hợp" : "Chưa có model khả dụng";
    modelPickerList.appendChild(empty);
  }
}
function openModelPicker() {
  if (!modelPickerPanel) { if (modelSelect) modelSelect.focus(); return; }
  renderModelPickerList(modelSearch.value.trim().toLowerCase());
  modelPickerPanel.style.display = "";
  if (modelSearch) modelSearch.focus();
}
function closeModelPicker() {
  if (modelPickerPanel) modelPickerPanel.style.display = "none";
}
if (modelPickerBtn) {
  modelPickerBtn.addEventListener("click", () => {
    if (modelPickerPanel.style.display === "none") openModelPicker();
    else closeModelPicker();
  });
}
if (modelSearch) modelSearch.addEventListener("input", () => renderModelPickerList(modelSearch.value.trim().toLowerCase()));
document.addEventListener("click", (ev) => {
  if (modelPickerPanel && modelPickerPanel.style.display !== "none" && !modelPickerWrap.contains(ev.target)) closeModelPicker();
});
modelSelect.addEventListener("change", updateModelPickerLabel);

async function loadModels() {
  try {
    const res = await fetch("/api/coding/models", {
      headers: { Authorization: "Bearer " + token },
    });
    if (res.status === 401) { expireAuth(); return; }
    if (!res.ok) throw new Error("models failed");
    const data = await res.json().catch(() => ({}));
    const list = Array.isArray(data.data) ? data.data : (Array.isArray(data) ? data : []);
    const ids = list.map((m) => (typeof m === "string" ? m : (m && m.id) || "")).filter(Boolean);
    modelSelect.innerHTML = "";
    if (!ids.length) {
      const opt = document.createElement("option");
      opt.value = "";
      opt.textContent = "Chưa có model khả dụng";
      modelSelect.appendChild(opt);
      return;
    }
    const autoOpt = document.createElement("option");
    autoOpt.value = "auto";
    autoOpt.textContent = "Tự động (Auto)";
    modelSelect.appendChild(autoOpt);
    ids.forEach((id) => {
      if (id === "auto") return;
      const opt = document.createElement("option");
      opt.value = id;
      opt.textContent = id;
      modelSelect.appendChild(opt);
    });
    modelSelect.value = savedModel === "auto" ? "auto"
      : (savedModel && ids.includes(savedModel) ? savedModel : "auto");
    saveSettings();
    updateModelPickerLabel();
  } catch (e) {
    modelSelect.innerHTML = "";
    const opt = document.createElement("option");
    opt.value = "";
    opt.textContent = "Không tải được danh sách model";
    modelSelect.appendChild(opt);
    setStatus("Không tải được danh sách model. Vui lòng tải lại trang.");
  }
}

/* ---------- Gửi nhiệm vụ qua SSE ---------- */


/* ---------- Thẻ hỏi người dùng của agent (công cụ question) ---------- */
function createQuestionCard(ev) {
  const questionId = (ev && ev.questionId) || "";
  if (!questionId || questionCards.has(questionId)) return;
  const card = document.createElement("div");
  card.className = "approval-card question-card";
  const titleEl = document.createElement("div");
  titleEl.className = "approval-title";
  titleEl.textContent = "Agent đang hỏi bạn";
  card.appendChild(titleEl);
  const qEl = document.createElement("div");
  qEl.className = "question-text";
  qEl.textContent = String(ev.question || "");
  card.appendChild(qEl);

  const actionsEl = document.createElement("div");
  actionsEl.className = "question-options";
  const options = Array.isArray(ev.options) ? ev.options : [];
  const submitAnswer = async (answer) => {
    const text = String(answer || "").trim();
    if (!text) return;
    try {
      await fetch("/api/coding/questions/" + encodeURIComponent(questionId), {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
        body: JSON.stringify({ answer: text }),
      });
    } catch (e) {}
    markQuestionResolved(questionId, text);
  };
  for (const opt of options) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "question-opt";
    b.textContent = String(opt);
    b.addEventListener("click", () => submitAnswer(String(opt)));
    actionsEl.appendChild(b);
  }
  if (options.length) card.appendChild(actionsEl);

  const row = document.createElement("div");
  row.className = "question-row";
  const input = document.createElement("input");
  input.type = "text";
  input.className = "question-input";
  input.placeholder = "Hoặc gõ câu trả lời của bạn…";
  input.addEventListener("keydown", (e2) => {
    if (e2.key === "Enter") { e2.preventDefault(); submitAnswer(input.value); }
  });
  const sendB = document.createElement("button");
  sendB.type = "button";
  sendB.className = "btn btn-primary btn-sm";
  sendB.textContent = "Trả lời";
  sendB.addEventListener("click", () => submitAnswer(input.value));
  row.append(input, sendB);
  card.appendChild(row);

  const resolvedEl = document.createElement("div");
  resolvedEl.className = "approval-resolved";
  resolvedEl.style.display = "none";
  card.appendChild(resolvedEl);

  timeline.appendChild(card);
  questionCards.set(questionId, { card, resolvedEl, input, sendB, optionBtns: [...actionsEl.querySelectorAll("button")] });
  scrollTimeline();
  input.focus();
}
function markQuestionResolved(questionId, answer) {
  const refs = questionCards.get(questionId);
  if (!refs) return;
  questionCards.delete(questionId);
  refs.input.disabled = true;
  refs.sendB.disabled = true;
  refs.optionBtns.forEach((b) => { b.disabled = true; });
  refs.resolvedEl.style.display = "";
  refs.resolvedEl.textContent = answer ? `Bạn đã trả lời: ${answer}` : "Chưa trả lời câu hỏi này.";
}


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
      renderSessionList();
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


/* ---------- Lệnh / (slash commands) ----------
   Gõ / ở đầu ô nhập để mở palette; lệnh dựng sẵn chạy ngay tại trình duyệt,
   lệnh tuỳ chỉnh nạp từ file Markdown trong workspace (xem GET /api/coding/commands):
   $ARGUMENTS = toàn bộ đối số, $1..$n = từng đối số, khối !`lệnh` chạy qua máy chủ. */
function parsePositionalArgs(s) {
  const out = [];
  const re = /"([^"]*)"|'([^']*)'|(\S+)/g;
  let m;
  while ((m = re.exec(String(s || "")))) out.push(m[1] ?? m[2] ?? m[3]);
  return out;
}

function showShellApprovalCard(info) {
  return new Promise((resolve) => {
    const card = document.createElement("div");
    card.className = "approval-card";
    const titleEl = document.createElement("div");
    titleEl.className = "approval-title";
    titleEl.textContent = "Cần duyệt lệnh shell";
    card.appendChild(titleEl);
    if (info.reason) {
      const r = document.createElement("div");
      r.className = "approval-reason";
      r.textContent = String(info.reason);
      card.appendChild(r);
    }
    const cmdEl = document.createElement("pre");
    cmdEl.className = "cmd";
    cmdEl.textContent = String(info.command || "");
    card.appendChild(cmdEl);
    const actions = document.createElement("div");
    actions.className = "approval-actions";
    const allowBtn = document.createElement("button");
    allowBtn.type = "button"; allowBtn.className = "btn btn-primary btn-sm"; allowBtn.textContent = "Duyệt";
    const denyBtn = document.createElement("button");
    denyBtn.type = "button"; denyBtn.className = "btn btn-danger btn-sm"; denyBtn.textContent = "Từ chối";
    const done = (decision) => {
      allowBtn.disabled = true; denyBtn.disabled = true;
      const note = document.createElement("div");
      note.className = "approval-resolved" + (decision === "deny" ? " denied" : "");
      note.textContent = decision === "deny" ? "Đã từ chối" : "Đã duyệt";
      actions.appendChild(note);
      resolve(decision !== "deny");
    };
    allowBtn.addEventListener("click", async () => {
      try {
        await fetch("/api/coding/approvals/" + encodeURIComponent(info.approvalId), {
          method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
          body: JSON.stringify({ decision: "allow" }),
        });
      } catch (e) {}
      done("allow");
    });
    denyBtn.addEventListener("click", async () => {
      try {
        await fetch("/api/coding/approvals/" + encodeURIComponent(info.approvalId), {
          method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
          body: JSON.stringify({ decision: "deny" }),
        });
      } catch (e) {}
      done("deny");
    });
    actions.append(allowBtn, denyBtn);
    card.appendChild(actions);
    timeline.appendChild(card);
    scrollTimeline();
  });
}

async function execShellBlock(command) {
  const base = { workspace: workspaceInput.value.trim() || DEFAULT_WORKSPACE, command, permissionMode: modeSelect.value || "ask" };
  const callShell = async (extra) => {
    const res = await fetch("/api/coding/commands/shell", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
      body: JSON.stringify({ ...base, ...extra }),
    });
    return { status: res.status, json: await res.json().catch(() => ({})) };
  };
  let { status, json } = await callShell({});
  if (json.status === "approval_required") {
    const ok = await showShellApprovalCard(json);
    if (!ok) return "(Người dùng đã từ chối chạy lệnh shell trong mẫu lệnh.)";
    ({ status, json } = await callShell({ approvalId: json.approvalId }));
  }
  if (status === 200 && json.status === "completed") return String(json.output || "");
  if (json.status === "denied") return "(Lệnh shell đã bị từ chối.)";
  return `(Không chạy được lệnh shell: ${json.detail || "lỗi" })`;
}

async function loadCustomCommands() {
  customCommands = [];
  if (!token) return;
  try {
    const ws = workspaceInput.value.trim() || DEFAULT_WORKSPACE;
    const res = await fetch("/api/coding/commands?workspace=" + encodeURIComponent(ws), {
      headers: { Authorization: "Bearer " + token },
    });
    if (res.status === 401) { expireAuth(); return; }
    if (!res.ok) return;
    const j = await res.json().catch(() => ({}));
    customCommands = Array.isArray(j.commands) ? j.commands : [];
  } catch (e) {}
}

function setSelectValue(sel, value) {
  sel.value = value;
  sel.dispatchEvent(new Event("input", { bubbles: true }));
  sel.dispatchEvent(new Event("change", { bubbles: true }));
}

function builtinCommands() {
  return [
    { name: "new", desc: "Phiên làm việc mới", run: () => newSessionBtn.click() },
    { name: "sessions", desc: "Xem danh sách phiên làm việc", run: () => { sessionList.scrollIntoView({ behavior: "smooth", block: "nearest" }); setStatus("Chọn một phiên ở danh sách bên trái"); } },
    {
      name: "rename", desc: "Đổi tên phiên: /rename <tên mới>",
      run: async (argsStr) => {
        if (!currentSessionId) { appendErrorBubble("Chưa có phiên nào để đổi tên. Hãy gửi một nhiệm vụ trước."); return; }
        if (!argsStr) { appendErrorBubble("Thiếu tên mới. Ví dụ: /rename Sửa lỗi đăng nhập"); return; }
        const res = await fetch("/api/coding/sessions/" + encodeURIComponent(currentSessionId), {
          method: "PATCH", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
          body: JSON.stringify({ title: argsStr }),
        });
        if (res.status === 401) { expireAuth(); return; }
        if (!res.ok) { appendErrorBubble("Đổi tên phiên không thành công. Vui lòng thử lại sau ít phút."); return; }
        await loadSessions();
        setStatus("Đã đổi tên phiên");
      },
    },
    {
      name: "clear", desc: "Xoá ngữ cảnh hội thoại trong phiên hiện tại",
      run: async () => {
        if (!currentSessionId) { resetTimelineState(); return; }
        const res = await fetch("/api/coding/sessions/" + encodeURIComponent(currentSessionId) + "/clear", {
          method: "POST", headers: { Authorization: "Bearer " + token },
        });
        if (res.status === 401) { expireAuth(); return; }
        if (!res.ok) { appendErrorBubble("Xoá ngữ cảnh không thành công. Vui lòng thử lại sau ít phút."); return; }
        resetTimelineState();
        appendAssistantText("Đã xoá ngữ cảnh hội thoại trong phiên này. Các tin nhắn trước đó không còn được gửi cho model nữa; lịch sử hiển thị vẫn giữ nguyên khi bạn mở lại phiên.");
        setStatus("Đã xoá ngữ cảnh");
      },
    },
    {
      name: "compact", desc: "Tóm tắt ngữ cảnh cũ cho gọn",
      run: async () => {
        if (!currentSessionId) { appendErrorBubble("Chưa có phiên nào để tóm tắt. Hãy gửi một nhiệm vụ trước."); return; }
        setStatus("Đang tóm tắt ngữ cảnh…");
        const res = await fetch("/api/coding/sessions/" + encodeURIComponent(currentSessionId) + "/compact", {
          method: "POST", headers: { Authorization: "Bearer " + token },
        });
        if (res.status === 401) { expireAuth(); return; }
        const j = await res.json().catch(() => ({}));
        if (!res.ok) { appendErrorBubble("Tóm tắt ngữ cảnh không thành công. Vui lòng thử lại sau ít phút."); setStatus("Sẵn sàng"); return; }
        await openSession(currentSessionId);
        appendAssistantText("Đã nén ngữ cảnh hội thoại bằng bản tóm tắt ở đầu phiên.");
      },
    },
    {
      name: "export", desc: "Tải transcript phiên (.md)",
      run: async () => {
        if (!currentSessionId) { appendErrorBubble("Chưa có phiên nào để xuất. Hãy gửi một nhiệm vụ trước."); return; }
        const res = await fetch("/api/coding/sessions/" + encodeURIComponent(currentSessionId), {
          headers: { Authorization: "Bearer " + token },
        });
        if (res.status === 401) { expireAuth(); return; }
        if (!res.ok) { appendErrorBubble("Xuất transcript không thành công. Vui lòng thử lại sau ít phút."); return; }
        const data = await res.json().catch(() => ({}));
        const lines = [`# ${data.session?.title || "Phiên làm việc"}`, "", `Workspace: ${data.session?.workspace || ""}`, ""];
        for (const ev of data.events || []) {
          if (ev.kind === "text") lines.push(ev.role === "user" ? `## Bạn\n${ev.content || ""}` : `## AI\n${ev.content || ""}`, "");
          else if (ev.kind === "tool") lines.push(`- Công cụ ${ev.payload?.toolName || ""}: ${ev.payload?.status || ""} ${ev.payload?.argsSummary || ""}`);
        }
        const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "coding-session.md";
        a.click();
        URL.revokeObjectURL(a.href);
      },
    },
    { name: "stop", desc: "Dừng lượt đang chạy", run: () => { if (abortController) { try { abortController.abort(); } catch (e) {} } } },
    { name: "help", desc: "Liệt kê các lệnh /", run: () => appendAssistantText("Các lệnh gõ được trong ô nhiệm vụ:\n" + allSlashCommands().map((c) => `- /${c.name} — ${c.desc}`).join("\n")) },
    { name: "model", desc: "Mở chọn model", run: () => openModelPicker() },
    { name: "models", desc: "Mở chọn model", run: () => openModelPicker() },
    {
      name: "profile", desc: "Đổi chế độ làm việc: /profile build|plan|explore",
      run: (argsStr) => {
        if (!VALID_PROFILES.includes(argsStr)) { appendErrorBubble("Chế độ hợp lệ: build, plan, explore. Ví dụ: /profile plan"); return; }
        setSelectValue(profileSelect, argsStr);
        setStatus(`Chế độ làm việc: ${argsStr}`);
      },
    },
    {
      name: "mode", desc: "Đổi quyền: /mode ask|auto|accept",
      run: (argsStr) => {
        if (!VALID_MODES.includes(argsStr)) { appendErrorBubble("Chế độ quyền hợp lệ: ask, auto, accept. Ví dụ: /mode auto"); return; }
        setSelectValue(modeSelect, argsStr);
        setStatus(`Quyền hạn: ${argsStr}`);
      },
    },
    {
      name: "workspace", desc: "Đổi thư mục workspace: /workspace <đường dẫn>",
      run: (argsStr) => {
        if (!argsStr) { appendErrorBubble("Thiếu đường dẫn. Ví dụ: /workspace workspace/sample-app"); return; }
        workspaceInput.value = argsStr;
        workspaceInput.dispatchEvent(new Event("change", { bubbles: true }));
        loadCustomCommands();
        setStatus(`Workspace: ${argsStr}`);
      },
    },
    { name: "thinking", desc: "Bật/tắt suy luận sâu (chỉ tài khoản)", run: () => setDeepThink(!deepThink) },
    { name: "search", desc: "Bật/tắt tìm kiếm web (chỉ tài khoản)", run: () => setWebSearch(!webSearch) },
    { name: "reload", desc: "Tải lại danh sách model, phiên và lệnh tuỳ chỉnh từ máy chủ", run: async () => { await loadModels(); await loadSessions(); await loadCustomCommands(); setStatus("Đã tải lại từ máy chủ"); } },
    {
      name: "btw",
      desc: "Hỏi nhanh dựa ngữ cảnh phiên, không lưu lịch sử: /btw <câu hỏi>",
      run: async (argsStr) => {
        if (!argsStr) { appendErrorBubble("Thiếu câu hỏi. Ví dụ: /btw File nào xử lý đăng nhập?"); return; }
        if (isStreaming) { appendErrorBubble("Đang có lượt chạy dở — hãy chờ lượt đó xong rồi hỏi nhanh."); return; }
        appendUserBubble(`(hỏi nhanh) ${argsStr}`);
        setStatus("Đang hỏi nhanh…");
        try {
          const res = await fetch("/api/coding/btw", {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
            body: JSON.stringify({ sessionId: currentSessionId || undefined, question: argsStr, model: modelSelect.value || "" }),
          });
          const jj = await res.json().catch(() => ({}));
          if (res.status === 401) { expireAuth(); return; }
          if (!res.ok) { appendErrorBubble("Chưa hỏi nhanh được lúc này. Vui lòng thử lại sau ít phút."); return; }
          appendAssistantText(`**Đáp nhanh**\n\n${jj.answer || ""}`);
        } catch (e) {
          appendErrorBubble("Không kết nối được máy chủ. Vui lòng kiểm tra lại đường truyền rồi thử lại.");
        } finally {
          if (token) setStatus("Sẵn sàng");
        }
      },
    },
    {
      name: "init",
      desc: "Tạo/cập nhật AGENTS.md trong workspace",
      run: () => {
        if (profileSelect.value !== "build") setSelectValue(profileSelect, "build");
        sendTask("Hãy tạo hoặc cập nhật file AGENTS.md ở gốc workspace này theo mẫu chuẩn của dự án: gồm (1) giới thiệu ngắn về project và cấu trúc chính, (2) cách chạy và kiểm tra (các lệnh npm có sẵn trong package.json nếu có), (3) quy ước code và phong cách nổi bật quan sát được từ codebase, (4) các vùng/file không nên tự ý sửa. Trước khi viết, hãy đọc cấu trúc workspace và các file cấu hình liên quan. Nếu AGENTS.md đã tồn tại, giữ nguyên phần hữu ích và chỉ bổ sung phần còn thiếu. Sau đó báo cáo ngắn gọn những gì đã tạo/thêm.");
      },
    },
    {
      name: "undo",
      desc: "Hoàn tác lượt sửa file gần nhất trong phiên",
      run: async () => {
        if (!currentSessionId) { appendErrorBubble("Chưa có phiên nào để hoàn tác. Hãy gửi một nhiệm vụ trước."); return; }
        try {
          const res = await fetch("/api/coding/sessions/" + encodeURIComponent(currentSessionId) + "/undo", {
            method: "POST", headers: { Authorization: "Bearer " + token },
          });
          const jj = await res.json().catch(() => ({}));
          if (res.status === 401) { expireAuth(); return; }
          if (!res.ok) { appendErrorBubble("Hoàn tác không thành công. Vui lòng thử lại sau ít phút."); return; }
          if (jj.status === "nothing") appendAssistantText(jj.detail || "Không có lượt sửa nào để hoàn tác trong phiên này.");
          else appendAssistantText(`Đã hoàn tác lượt sửa gần nhất. File đã khôi phục: ${(jj.files || []).join(", ") || "—"}. Gõ /redo để làm lại.`);
        } catch (e) { appendErrorBubble("Không kết nối được máy chủ. Vui lòng kiểm tra lại đường truyền rồi thử lại."); }
      },
    },
    {
      name: "redo",
      desc: "Làm lại lượt vừa hoàn tác",
      run: async () => {
        if (!currentSessionId) { appendErrorBubble("Chưa có phiên nào để làm lại. Hãy gửi một nhiệm vụ trước."); return; }
        try {
          const res = await fetch("/api/coding/sessions/" + encodeURIComponent(currentSessionId) + "/redo", {
            method: "POST", headers: { Authorization: "Bearer " + token },
          });
          const jj = await res.json().catch(() => ({}));
          if (res.status === 401) { expireAuth(); return; }
          if (!res.ok) { appendErrorBubble("Làm lại không thành công. Vui lòng thử lại sau ít phút."); return; }
          if (jj.status === "nothing") appendAssistantText(jj.detail || "Không có lượt nào vừa hoàn tác để làm lại.");
          else appendAssistantText(`Đã làm lại lượt sửa vừa hoàn tác. File đã áp dụng: ${(jj.files || []).join(", ") || "—"}.`);
        } catch (e) { appendErrorBubble("Không kết nối được máy chủ. Vui lòng kiểm tra lại đường truyền rồi thử lại."); }
      },
    },
    {
      name: "fork",
      desc: "Nhân bản phiên hiện tại thành phiên mới",
      run: async () => {
        if (!currentSessionId) { appendErrorBubble("Chưa có phiên nào để nhân bản. Hãy gửi một nhiệm vụ trước."); return; }
        try {
          const res = await fetch("/api/coding/sessions/" + encodeURIComponent(currentSessionId) + "/fork", {
            method: "POST", headers: { Authorization: "Bearer " + token },
          });
          const jj = await res.json().catch(() => ({}));
          if (res.status === 401) { expireAuth(); return; }
          if (!res.ok || !jj.session?.id) { appendErrorBubble("Nhân bản phiên không thành công. Vui lòng thử lại sau ít phút."); return; }
          await loadSessions();
          await openSession(jj.session.id);
          setStatus("Đã nhân bản phiên");
        } catch (e) { appendErrorBubble("Không kết nối được máy chủ. Vui lòng kiểm tra lại đường truyền rồi thử lại."); }
      },
    },
    {
      name: "goal",
      desc: "Đặt mục tiêu cho phiên (agent tự rà soát tới khi đạt): /goal <mục tiêu> · pause/resume/clear",
      run: async (argsStr) => {
        const trimmed = String(argsStr || "").trim();
        if (!trimmed) { appendErrorBubble("Thiếu mục tiêu. Ví dụ: /goal Toàn bộ test xanh và không còn cảnh báo lint."); return; }
        const sub = trimmed.toLowerCase();
        if (["pause", "resume", "clear"].includes(sub)) {
          if (!currentSessionId) { appendErrorBubble("Chưa có phiên nào để điều khiển mục tiêu. Hãy gửi một nhiệm vụ trước."); return; }
          try {
            const res = await fetch("/api/coding/sessions/" + encodeURIComponent(currentSessionId) + "/goal", {
              method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
              body: JSON.stringify({ action: sub }),
            });
            const jj = await res.json().catch(() => ({}));
            if (res.status === 401) { expireAuth(); return; }
            if (!res.ok) { appendErrorBubble(jj.detail || "Chưa xử lý được mục tiêu lúc này. Vui lòng thử lại sau ít phút."); return; }
            appendAssistantText(sub === "pause" ? "Đã tạm dừng mục tiêu của phiên này." : sub === "resume" ? "Đã tiếp tục theo dõi mục tiêu của phiên này." : "Đã xoá mục tiêu của phiên này.");
          } catch (e) { appendErrorBubble("Không kết nối được máy chủ. Vui lòng kiểm tra lại đường truyền rồi thử lại."); }
          return;
        }
        if (currentSessionId) {
          try {
            const res = await fetch("/api/coding/sessions/" + encodeURIComponent(currentSessionId) + "/goal", {
              method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
              body: JSON.stringify({ action: "set", goal: trimmed }),
            });
            if (res.status === 401) { expireAuth(); return; }
            if (!res.ok) { appendErrorBubble("Chưa đặt được mục tiêu lúc này. Vui lòng thử lại sau ít phút."); return; }
          } catch (e) { appendErrorBubble("Không kết nối được máy chủ. Vui lòng kiểm tra lại đường truyền rồi thử lại."); return; }
        }
        if (isStreaming) { appendErrorBubble("Đang có lượt chạy dở — hãy chờ lượt đó xong rồi đặt mục tiêu mới."); return; }
        sendTask(`Mục tiêu cần đạt:\n${trimmed}\n\nHãy thực hiện nhiệm vụ này cho tới khi mục tiêu đạt. Khi báo cáo cuối, nêu rõ bằng chứng đã đạt mục tiêu (file đã đổi, kết quả kiểm tra).`, { goal: trimmed });
      },
    },
    {
      name: "schedule",
      desc: "Hẹn nhắc việc: /schedule add <5m|14:30> <nội dung> · list · pause/resume/delete <id>",
      run: async (argsStr) => {
        const trimmed = String(argsStr || "").trim();
        const usage = "Cách dùng: /schedule add 5m <nội dung> · /schedule add 14:30 <nội dung> · /schedule list · /schedule pause|resume|delete <id ngắn>";
        if (!trimmed) { appendAssistantText(usage); return; }
        try {
          if (trimmed === "list") {
            const res = await fetch("/api/coding/schedules", { headers: { Authorization: "Bearer " + token } });
            if (res.status === 401) { expireAuth(); return; }
            const jj = await res.json().catch(() => ({}));
            if (!res.ok) { appendErrorBubble("Chưa xem được danh sách lịch hẹn lúc này."); return; }
            const list = Array.isArray(jj.schedules) ? jj.schedules : [];
            if (!list.length) { appendAssistantText("Chưa có lịch hẹn nào."); return; }
            const lines = list.map((sc) => `- \`${String(sc.id).slice(0, 8)}\` lúc ${new Date(sc.run_at).toLocaleString("vi-VN")} [${sc.status}] ${String(sc.prompt || "").slice(0, 80)}`);
            appendAssistantText("**Lịch hẹn của bạn**\n" + lines.join("\n"));
            return;
          }
          const actionMatch = trimmed.match(/^(pause|resume|delete)\s+(\S+)$/);
          if (actionMatch) {
            const res = await fetch("/api/coding/schedules/" + encodeURIComponent(actionMatch[2]) + "/" + actionMatch[1], {
              method: "POST", headers: { Authorization: "Bearer " + token },
            });
            if (res.status === 401) { expireAuth(); return; }
            if (!res.ok) { appendErrorBubble("Không tìm thấy lịch hẹn đó. Hãy xem lại bằng /schedule list."); return; }
            appendAssistantText(actionMatch[1] === "delete" ? "Đã xoá lịch hẹn." : actionMatch[1] === "pause" ? "Đã tạm dừng lịch hẹn." : "Đã tiếp tục lịch hẹn.");
            return;
          }
          const addMatch = trimmed.match(/^add\s+(?:(\d+)m|(\d{1,2}):(\d{2}))\s+([\s\S]+)$/);
          if (addMatch) {
            let runAt;
            if (addMatch[1]) runAt = Date.now() + Number(addMatch[1]) * 60000;
            else {
              runAt = new Date();
              runAt.setHours(Number(addMatch[2]), Number(addMatch[3]), 0, 0);
              if (runAt.getTime() <= Date.now()) runAt.setDate(runAt.getDate() + 1);
              runAt = runAt.getTime();
            }
            const res = await fetch("/api/coding/schedules", {
              method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
              body: JSON.stringify({
                prompt: addMatch[4].trim(),
                runAt,
                workspace: workspaceInput.value.trim() || DEFAULT_WORKSPACE,
                sessionId: currentSessionId || undefined,
                profile: profileSelect.value || "build",
                mode: modeSelect.value || "ask",
                model: modelSelect.value || undefined,
              }),
            });
            const jj = await res.json().catch(() => ({}));
            if (res.status === 401) { expireAuth(); return; }
            if (!res.ok) { appendErrorBubble("Chưa hẹn được lúc này. Vui lòng thử lại sau ít phút."); return; }
            appendAssistantText(`Đã hẹn lúc **${new Date(runAt).toLocaleString("vi-VN")}**: ${addMatch[4].trim()}`);
            return;
          }
          appendAssistantText(usage);
        } catch (e) {
          appendErrorBubble("Không kết nối được máy chủ. Vui lòng kiểm tra lại đường truyền rồi thử lại.");
        }
      },
    },
    {
      name: "mcp",
      desc: "Xem trạng thái các máy chủ MCP và công cụ của chúng",
      run: async () => {
        setStatus("Đang kiểm tra máy chủ MCP…");
        try {
          const res = await fetch("/api/coding/mcp/status", { headers: { Authorization: "Bearer " + token } });
          if (res.status === 401) { expireAuth(); return; }
          const jj = await res.json().catch(() => ({}));
          if (!res.ok) { appendErrorBubble("Chưa xem được trạng thái MCP lúc này. Vui lòng thử lại sau ít phút."); return; }
          const servers = Array.isArray(jj.servers) ? jj.servers : [];
          if (!servers.length) {
            appendAssistantText("Chưa khai báo máy chủ MCP nào. (Quản trị viên khai trong file cấu hình MCP của dự án.)");
            return;
          }
          const statusLabel = (st) => st === "connected" ? "đã kết nối" : st === "disabled" ? "đã tắt" : "lỗi kết nối";
          const lines = servers.map((sv) => {
            const toolsTxt = (sv.tools || []).length ? (sv.tools || []).join(", ") : "(chưa có công cụ)";
            const errTxt = sv.error ? ` — ${sv.error}` : "";
            return `- **${sv.name}** [${statusLabel(sv.status)}${sv.transport ? ", " + sv.transport : ""}${sv.era ? ", era " + sv.era : ""}${sv.trusted ? ", tin cậy" : ""}]${errTxt}: ${toolsTxt}`;
          });
          appendAssistantText("**Máy chủ MCP**\n" + lines.join("\n"));
        } catch (e) {
          appendErrorBubble("Không kết nối được máy chủ. Vui lòng kiểm tra lại đường truyền rồi thử lại.");
        } finally {
          if (token) setStatus("Sẵn sàng");
        }
      },
    },
    {
      name: "agents", desc: "Liệt kê chế độ agent hiện có",
      run: () => {
        appendAssistantText("**Các chế độ agent của trang Code**\n- `build` — được sửa file và chạy lệnh kiểm tra theo quyền đã chọn.\n- `plan` — chỉ phân tích và đề xuất kế hoạch, không sửa file.\n- `explore` — chỉ tìm kiếm và đọc để trả lời câu hỏi về codebase.\n\nĐổi nhanh bằng `/profile build`, `/profile plan` hoặc `/profile explore`.");
        profileSelect.focus();
      },
    },
    {
      name: "usage", desc: "Thống kê phiên hiện tại",
      run: () => appendAssistantText([
        "**Thống kê phiên hiện tại**",
        `- Model: ${modelSelect.value || "chưa chọn"}`,
        `- Workspace: ${workspaceInput.value.trim() || DEFAULT_WORKSPACE}`,
        `- Chế độ: ${profileSelect.value} · Quyền: ${modeSelect.value}`,
        `- Số phiên đã lưu: ${sessionsCache.length}`,
        `- Số thẻ công cụ trong phiên này: ${toolCards.size}`,
        `- Số yêu cầu duyệt: ${approvalCards.size}`,
      ].join("\n")),
    },
    {
      name: "diff", desc: "Xem các thay đổi file trong phiên này",
      run: () => {
        const diffs = [];
        toolCards.forEach((refs) => {
          const t = refs.diffBox?.textContent?.trim();
          if (t) diffs.push(t);
        });
        if (!diffs.length) { appendAssistantText("Chưa có thay đổi file nào trong phiên này."); return; }
        appendAssistantText("```diff\n" + diffs.join("\n\n") + "\n```");
      },
    },
    {
      name: "test", desc: "Chạy kiểm tra của workspace qua shell",
      run: () => {
        if (profileSelect.value !== "build") setSelectValue(profileSelect, "build");
        sendTask("Hãy chạy kiểm tra của workspace bằng shell (npm test nếu có, không thì npm run check) và báo cáo kết quả ngắn gọn.");
      },
    },
    {
      name: "review", desc: "Review code tìm lỗi và test còn thiếu: /review <đối tượng>",
      run: (argsStr) => {
        setSelectValue(profileSelect, "plan");
        sendTask(`Review ${argsStr || "workspace hiện tại"} for bugs and missing tests. Report bugs first, then missing tests. Hãy dùng grep/read để kiểm tra trước khi kết luận.`);
      },
    },
  ];
}

function allSlashCommands() {
  const list = builtinCommands().map((c) => ({ kind: "builtin", name: c.name, desc: c.desc, run: c.run }));
  for (const c of customCommands) list.push({ kind: "custom", name: c.name, desc: c.description || "Lệnh tuỳ chỉnh", cmd: c });
  return list;
}

function slashQuery() {
  const v = taskInput.value;
  if (!v.startsWith("/") || v.includes("\n")) return null;
  const sp = v.indexOf(" ");
  return (sp === -1 ? v.slice(1) : v.slice(1, sp)).toLowerCase();
}

function closePalette() {
  commandPalette.style.display = "none";
  paletteItems = [];
  paletteIndex = 0;
}

function renderPalette() {
  const q = slashQuery();
  if (q === null) { closePalette(); return; }
  paletteItems = allSlashCommands().filter((c) => c.name.toLowerCase().includes(q));
  if (!paletteItems.length) {
    commandPalette.innerHTML = '<div class="command-empty">Không tìm thấy lệnh phù hợp</div>';
    commandPalette.style.display = "";
    paletteIndex = 0;
    return;
  }
  paletteIndex = Math.min(Math.max(paletteIndex, 0), paletteItems.length - 1);
  commandPalette.innerHTML = "";
  paletteItems.forEach((c, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "command-item" + (i === paletteIndex ? " active" : "");
    const nm = document.createElement("span");
    nm.className = "cmd-name";
    nm.textContent = "/" + c.name;
    const ds = document.createElement("span");
    ds.className = "cmd-desc";
    ds.textContent = c.desc || "";
    b.append(nm, ds);
    b.addEventListener("click", () => { paletteIndex = i; executePaletteSelection(); });
    commandPalette.appendChild(b);
  });
  commandPalette.style.display = "";
}

async function runCustomCommand(cmd, argsStr) {
  if (cmd.agent && VALID_PROFILES.includes(cmd.agent)) setSelectValue(profileSelect, cmd.agent);
  if (cmd.model && [...modelSelect.options].some((o) => o.value === cmd.model)) modelSelect.value = cmd.model;
  const positional = parsePositionalArgs(argsStr);
  let prompt = String(cmd.template || "");
  const blocks = [...prompt.matchAll(/!`([^`]+)`/g)];
  for (const m of blocks) {
    const cmdStr = m[1].replaceAll("$ARGUMENTS", argsStr).replace(/\$(\d+)/g, (_, n) => positional[Number(n) - 1] || "");
    const out = await execShellBlock(cmdStr);
    prompt = prompt.replace(m[0], out);
  }
  const hadPlaceholder = /\$ARGUMENTS|\$\d+/.test(String(cmd.template || ""));
  prompt = prompt.replaceAll("$ARGUMENTS", argsStr).replace(/\$(\d+)/g, (_, n) => positional[Number(n) - 1] || "");
  if (!hadPlaceholder && argsStr) prompt += `\n\n${argsStr}`;
  saveSettings();
  sendTask(prompt.trim());
}

async function executePaletteSelection() {
  const c = paletteItems[paletteIndex];
  if (!c) return;
  const raw = taskInput.value;
  const sp = raw.indexOf(" ");
  const argsStr = sp === -1 ? "" : raw.slice(sp + 1).trim();
  closePalette();
  taskInput.value = "";
  autoResizeTextarea();
  try {
    if (c.kind === "builtin") await c.run(argsStr);
    else await runCustomCommand(c.cmd, argsStr);
  } catch (e) {
    appendErrorBubble("Không thực thi được lệnh này. Vui lòng thử lại sau ít phút.");
  }
}


/* ---------- Gắn file bằng @path (hỗ trợ kèm khoảng dòng #từ-đến) ---------- */
async function loadWorkspaceFiles() {
  const ws = workspaceInput.value.trim() || DEFAULT_WORKSPACE;
  if (workspaceFilesFor === ws && workspaceFiles.length) return workspaceFiles;
  try {
    const res = await fetch("/api/coding/files?workspace=" + encodeURIComponent(ws), {
      headers: { Authorization: "Bearer " + token },
    });
    if (res.status === 401) { expireAuth(); return []; }
    if (!res.ok) return [];
    const j = await res.json().catch(() => ({}));
    workspaceFiles = Array.isArray(j.files) ? j.files : [];
    workspaceFilesFor = ws;
  } catch (e) { workspaceFiles = []; }
  return workspaceFiles;
}
function atTokenAtCursor() {
  const cursor = taskInput.selectionStart || taskInput.value.length;
  const before = taskInput.value.slice(0, cursor);
  const m = before.match(/(?:^|\s)@([^\s]*)$/);
  if (!m) return null;
  return { query: m[1], start: cursor - m[0].length + (m[0].startsWith("@") ? 0 : 1), cursor };
}
function closeFilePalette() {
  filePalette.style.display = "none";
  fileItems = [];
  fileIndex = 0;
}
function pickFileItem() {
  const tok = atTokenAtCursor();
  const item = fileItems[fileIndex];
  if (!tok || !item) return;
  const after = taskInput.value.slice(tok.cursor);
  taskInput.value = taskInput.value.slice(0, tok.start) + "@" + item + " " + after;
  const pos = tok.start + item.length + 2;
  taskInput.focus();
  try { taskInput.setSelectionRange(pos, pos); } catch (e) {}
  closeFilePalette();
  autoResizeTextarea();
}
async function renderFilePalette() {
  const tok = atTokenAtCursor();
  if (!tok || isStreaming) { closeFilePalette(); return; }
  const files = await loadWorkspaceFiles();
  const q = tok.query.toLowerCase();
  fileItems = files.filter((f) => !q || f.toLowerCase().includes(q)).slice(0, 12);
  if (!atTokenAtCursor()) { closeFilePalette(); return; }
  if (!fileItems.length) {
    filePalette.innerHTML = '<div class="command-empty">Không tìm thấy file phù hợp trong workspace</div>';
    filePalette.style.display = "";
    return;
  }
  fileIndex = Math.min(Math.max(fileIndex, 0), fileItems.length - 1);
  filePalette.innerHTML = "";
  fileItems.forEach((f, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "command-item" + (i === fileIndex ? " active" : "");
    const nm = document.createElement("span");
    nm.className = "cmd-name";
    nm.textContent = "@" + f;
    const ds = document.createElement("span");
    ds.className = "cmd-desc";
    ds.textContent = "Gắn file vào nhiệm vụ";
    b.append(nm, ds);
    b.addEventListener("click", () => { fileIndex = i; pickFileItem(); });
    filePalette.appendChild(b);
  });
  filePalette.style.display = "";
}
async function expandAtRefs(message) {
  const re = /@([A-Za-z0-9_.\-]+(?:\/[A-Za-z0-9_.\-]+)*)(?:#(\d+)(?:-(\d+))?)?/g;
  const matches = [...String(message).matchAll(re)];
  if (!matches.length) return message;
  const seen = new Set();
  const parts = [message];
  let count = 0;
  for (const m of matches) {
    if (count >= 5) break;
    if (seen.has(m[0])) continue;
    seen.add(m[0]);
    count += 1;
    const pth = m[1];
    const from = m[2] ? Number(m[2]) : undefined;
    const to = m[3] ? Number(m[3]) : (m[2] ? Number(m[2]) : undefined);
    const params = new URLSearchParams({ workspace: workspaceInput.value.trim() || DEFAULT_WORKSPACE, path: pth });
    if (from) {
      params.set("offset", String(from));
      params.set("limit", String(to && to >= from ? to - from + 1 : 400));
    } else {
      params.set("limit", "400");
    }
    try {
      const res = await fetch("/api/coding/read-file?" + params.toString(), { headers: { Authorization: "Bearer " + token } });
      const j = await res.json().catch(() => ({}));
      if (res.ok && j.content) {
        const range = from ? ` (dòng ${from}${to && to !== from ? "-" + to : ""})` : "";
        parts.push(`\n\n--- Nội dung file ${pth}${range} ---\n${j.content}`);
      } else {
        parts.push(`\n\n(Không đọc được file đã gắn @${pth}.)`);
      }
    } catch (e) {
      parts.push(`\n\n(Không đọc được file đã gắn @${pth}.)`);
    }
  }
  return parts.join("");
}

function openSlashPaletteFromButton() {
  taskInput.focus();
  if (!taskInput.value.startsWith("/")) taskInput.value = "/" + taskInput.value;
  try { taskInput.setSelectionRange(taskInput.value.length, taskInput.value.length); } catch (e) {}
  paletteIndex = 0;
  renderPalette();
  autoResizeTextarea();
}

async function sendTask(message, extraBody = {}) {
  if (isStreaming || !token) return;
  saveSettings();
  appendUserBubble(message);
  isStreaming = true;
  let sessionsReloaded = false;
  const reloadSessionsOnce = () => {
    if (!sessionsReloaded) {
      sessionsReloaded = true;
      loadSessions();
    }
  };
  streamReloadSessions = reloadSessionsOnce;
  sendBtn.disabled = true;
  stopBtn.style.display = "";
  setStatus("Đang làm việc…");
  abortController = new AbortController();
  showTypingIndicator();
  try {
    const body = {
      message,
      workspace: workspaceInput.value.trim() || DEFAULT_WORKSPACE,
      profile: profileSelect.value || "build",
      permissionMode: modeSelect.value || "ask",
      model: modelSelect.value || "",
    };
    if (extraBody && typeof extraBody === "object") Object.assign(body, extraBody);
    if (currentSessionId && !body.sessionId) body.sessionId = currentSessionId;
    const res = await fetch("/api/coding/chat/stream", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
      body: JSON.stringify(body),
      signal: abortController.signal,
    });
    if (!res.ok) {
      finalizeAssistantBubble();
      if (res.status === 401) {
        appendErrorBubble("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
        expireAuth();
      } else {
        // Đọc mã lỗi cụ thể từ máy chủ để báo đúng nguyên nhân (workspace hay model),
        // thay vì một câu chung chung "kiểm tra lại workspace và model".
        let code = "";
        try { code = (await res.clone().json()).code || ""; } catch (e) {}
        if (code === "invalid_workspace")
          appendErrorBubble("Thư mục workspace không tồn tại hoặc không phải thư mục. Hãy kiểm tra lại đường dẫn workspace rồi thử lại.");
        else if (code === "model_not_allowed")
          appendErrorBubble("Model đã chọn hiện không khả dụng. Bạn hãy chọn một model khác rồi thử lại.");
        else appendErrorBubble(friendlyHttpError(res.status));
      }
      return;
    }
    if (!res.body) throw new Error("empty stream");
    const reader = res.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let buffer = "";
    const processLine = (rawLine) => {
      const line = String(rawLine).trim();
      if (!line || !line.startsWith("data:")) return;
      const payload = line.slice(5).trim();
      if (!payload || payload === "[DONE]") return;
      let ev;
      try { ev = JSON.parse(payload); } catch (e) { return; }
      handleStreamEvent(ev);
    };
    for (;;) {
      const result = await reader.read();
      if (result.done) break;
      buffer += decoder.decode(result.value, { stream: true });
      const parts = buffer.split("\n");
      buffer = parts.pop() || "";
      parts.forEach(processLine);
    }
    buffer += decoder.decode();
    if (buffer.trim()) processLine(buffer);
  } catch (e) {
    finalizeAssistantBubble();
    if (token) {
      if (e && e.name === "AbortError") appendErrorBubble("Đã dừng tạo phản hồi.");
      else appendErrorBubble("Không kết nối được máy chủ. Vui lòng kiểm tra lại đường truyền rồi thử lại.");
    }
  } finally {
    finalizeAssistantBubble();
    isStreaming = false;
    abortController = null;
    streamReloadSessions = null;
    sendBtn.disabled = false;
    stopBtn.style.display = "none";
    if (token) setStatus("Sẵn sàng");
    reloadSessionsOnce();
  }
}

function autoResizeTextarea() {
  taskInput.style.height = "auto";
  taskInput.style.height = Math.min(taskInput.scrollHeight, 160) + "px";
}

document.addEventListener("keydown", (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "p") {
    event.preventDefault();
    openSlashPaletteFromButton();
  }
});
if (openCommandsBtn) openCommandsBtn.addEventListener("click", openSlashPaletteFromButton);

composerForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const message = taskInput.value.trim();
  if (!message || isStreaming) return;
  taskInput.value = "";
  taskInput.style.height = "";
  if (message.startsWith("!") && message.length > 1) {
    // Dòng lệnh shell trực tiếp: chạy qua máy chủ với cổng quyền như mọi lệnh shell khác
    appendUserBubble(message);
    const out = await execShellBlock(message.slice(1).trim());
    appendAssistantText("```text\n" + out + "\n```");
    return;
  }
  const expanded = await expandAtRefs(message);
  sendTask(expanded);
});

taskInput.addEventListener("keydown", (event) => {
  if (fileItems.length && filePalette.style.display !== "none") {
    if (event.key === "ArrowDown") { event.preventDefault(); fileIndex = Math.min(fileIndex + 1, fileItems.length - 1); renderFilePalette(); return; }
    if (event.key === "ArrowUp") { event.preventDefault(); fileIndex = Math.max(fileIndex - 1, 0); renderFilePalette(); return; }
    if (event.key === "Escape") { event.preventDefault(); closeFilePalette(); return; }
    if ((event.key === "Enter" && !event.shiftKey) || event.key === "Tab") { event.preventDefault(); pickFileItem(); return; }
  }
  if (paletteItems.length && commandPalette.style.display !== "none") {
    if (event.key === "ArrowDown") { event.preventDefault(); paletteIndex = Math.min(paletteIndex + 1, paletteItems.length - 1); renderPalette(); return; }
    if (event.key === "ArrowUp") { event.preventDefault(); paletteIndex = Math.max(paletteIndex - 1, 0); renderPalette(); return; }
    if (event.key === "Escape") { event.preventDefault(); closePalette(); return; }
    if (event.key === "Tab" && !event.shiftKey) { event.preventDefault(); executePaletteSelection(); return; }
  }
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    if (isStreaming) return;
    if (paletteItems.length && commandPalette.style.display !== "none") { executePaletteSelection(); return; }
    if (typeof composerForm.requestSubmit === "function") composerForm.requestSubmit();
    else composerForm.dispatchEvent(new Event("submit", { cancelable: true }));
  }
});
taskInput.addEventListener("input", autoResizeTextarea);
taskInput.addEventListener("input", () => { paletteIndex = 0; fileIndex = 0; renderPalette(); renderFilePalette(); });
workspaceInput.addEventListener("change", () => { workspaceFiles = []; workspaceFilesFor = ""; loadCustomCommands(); });

stopBtn.addEventListener("click", () => {
  if (abortController) { try { abortController.abort(); } catch (e) {} }
});

/* ---------- Khởi động ---------- */

function readFragmentAuth() {
  if (!location.hash || location.hash.length < 2) return;
  try {
    const params = new URLSearchParams(location.hash.slice(1));
    const fragToken = params.get("token");
    const fragUser = params.get("user");
    if (fragToken) {
      token = fragToken;
      try { localStorage.setItem("nvchat_authToken", token); } catch (e) {}
    }
    if (fragUser) {
      let user = null;
      try {
        const parsed = JSON.parse(fragUser);
        user = typeof parsed === "string" ? { username: parsed } : parsed;
      } catch (e) {
        user = { username: fragUser };
      }
      if (user) {
        currentUser = user;
        storeUser(user);
      }
    }
    if (fragToken || fragUser)
      history.replaceState(null, "", location.pathname + location.search);
  } catch (e) {}
}

function checkHealth() {
  fetch("/api/health")
    .then((res) => setStatus(res.ok ? "Đã kết nối — hãy đăng nhập để bắt đầu" : "Chưa đăng nhập"))
    .catch(() => setStatus("Không kết nối được máy chủ"));
}

async function init() {
  readFragmentAuth();
  loadSettings();
  syncModeWarning();
  if (!token) {
    showLoginView();
    checkHealth();
    return;
  }
  setStatus("Đang kết nối…");
  try {
    const res = await fetch("/api/auth/me", {
      headers: { Authorization: "Bearer " + token },
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      const user = data.user || currentUser || { username: "" };
      enterWorkbench(typeof user === "string" ? { username: user } : user);
      return;
    }
    clearAuth();
    showLoginView();
  } catch (e) {
    clearAuth();
    showLoginView();
  }
}

init();
