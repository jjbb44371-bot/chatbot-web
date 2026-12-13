"use strict";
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
  codeSaveSettings();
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
  setCodeStatus("Đang làm việc…");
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
    if (token) setCodeStatus("Sẵn sàng");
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
