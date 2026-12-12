"use strict";
/* Chatbot AI — NVIDIA NIM (OpenAI-compatible API) */

const $ = (s) => document.querySelector(s);
const els = {
  form: $("#chatForm"), input: $("#input"), messages: $("#messages"),
  sendBtn: $("#sendBtn"), stopBtn: $("#stopBtn"),
  modelSelect: $("#modelSelect"),
  styleSelect: $("#styleSelect"),
  customField: $("#customField"), customInstruction: $("#customInstruction"),
  status: $("#statusText"),
  suggestions: $("#suggestions"),
  sessionList: $("#sessionList"), newChatBtn: $("#newChatBtn"),
  attachBtn: $("#attachBtn"), fileInput: $("#fileInput"), attachPreview: $("#attachPreview"),
  authBtn: $("#authBtn"), logoutBtn: $("#logoutBtn"), userChip: $("#userChip"),
  authModal: $("#authModal"), authClose: $("#authClose"), authTitle: $("#authTitle"),
  tabLogin: $("#tabLogin"), tabRegister: $("#tabRegister"),
  authForm: $("#authForm"), authUsername: $("#authUsername"), authPassword: $("#authPassword"),
  authError: $("#authError"), authSubmit: $("#authSubmit"),
  deepThinkBtn: $("#deepThinkBtn"), webSearchBtn: $("#webSearchBtn"),
  codeEntryBtn: $("#codeEntryBtn"),
  modelPicker: $("#modelPicker"), modelPickerBtn: $("#modelPickerBtn"),
  modelPickerLabel: $("#modelPickerLabel"), modelMenu: $("#modelMenu"),
};

const LS = {
  get(k, d) { try { const v = localStorage.getItem("nvchat_" + k); return v === null ? d : v; } catch { return d; } },
  set(k, v) { try { localStorage.setItem("nvchat_" + k, v); } catch {} },
};

let apiHistory = [];        // [{role, content}] gửi cho API (không gồm system)
let abortCtl = null;
let busy = false;
/* Full-stack: trạng thái kết nối backend + đoạn chat trên server */
let sessionId = "";
let backendOk = false;
let serverHasKey = false;
let applyingRemote = false;
let settingsTimer = null;
let lastSessions = [];
let authToken = LS.get("authToken", "");
let currentUser = null;
try { const u = JSON.parse(LS.get("currentUser", "null")); if (u && u.username) currentUser = u; } catch {}
let authMode = "login";
let deepThink = false; // suy luận sâu: chỉ có hiệu lực khi đã đăng nhập (máy chủ cũng kiểm tra lại)
let webSearch = false; // tìm kiếm web (agent loop phía máy chủ): chỉ tài khoản, chi tiết tải từ cài đặt tài khoản
let attachedFiles = []; // file chờ gửi: {name,type,size,kind,dataUrl?|text?|dataBase64?}

const SUGGESTIONS = [
  "Chào bạn, bạn làm được gì?",
  "Giải thích AI là gì bằng tiếng Việt dễ hiểu",
  "Viết hàm JavaScript tính tổng mảng",
  "Cho tôi kế hoạch học lập trình web 30 ngày",
  "Viết một đoạn giới thiệu ngắn về du lịch Đà Lạt",
];

/* Không có tin nhắn chào ban đầu: mở trang là khung chat trống (như ChatGPT),
   chỉ hiện các gợi ý câu hỏi phía trên ô nhập liệu. */

/* ---------- Markdown tối giản (an toàn: escape HTML trước) ---------- */
function escapeHtml(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function renderMarkdown(src) {
  const blocks = [];
  let t = escapeHtml(src).replace(/```(\w*)\n?([\s\S]*?)```/g, (_, lang, code) => {
    blocks.push(`<pre><code>${code.replace(/\n$/, "")}</code></pre>`);
    return `\u0000${blocks.length - 1}\u0000`;
  });
  t = t
    .replace(/`([^`\n]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>")
    .replace(/^###\s+(.+)$/gm, "<h4>$1</h4>")
    .replace(/^##\s+(.+)$/gm, "<h3>$1</h3>")
    .replace(/^#\s+(.+)$/gm, "<h3>$1</h3>")
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
    .replace(/(^|\s)(https?:\/\/[^\s<]+)/g, '$1<a href="$2" target="_blank" rel="noopener">$2</a>');
  // Danh sách - / 1.
  const lines = t.split("\n");
  let html = "", inUl = false, inOl = false;
  const closeLists = () => {
    if (inUl) { html += "</ul>"; inUl = false; }
    if (inOl) { html += "</ol>"; inOl = false; }
  };
  for (const line of lines) {
    const ph = line.match(/^\u0000(\d+)\u0000$/);
    if (ph) { closeLists(); html += blocks[+ph[1]]; continue; }
    if (/^\s*[-•]\s+/.test(line)) {
      if (!inUl) { closeLists(); html += "<ul>"; inUl = true; }
      html += `<li>${line.replace(/^\s*[-•]\s+/, "")}</li>`; continue;
    }
    if (/^\s*\d+\.\s+/.test(line)) {
      if (!inOl) { closeLists(); html += "<ol>"; inOl = true; }
      html += `<li>${line.replace(/^\s*\d+\.\s+/, "")}</li>`; continue;
    }
    closeLists();
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (/^<(h3|h4)>/.test(trimmed)) { html += trimmed; continue; }
    html += `<p>${trimmed}</p>`;
  }
  closeLists();
  return html.replace(/\u0000(\d+)\u0000/g, (_, i) => blocks[+i]); // placeholder sót (kẹt trong dòng)
}

/* ---------- Hiển thị tin nhắn ---------- */
function nowTime() {
  return new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
}
function addMessage(role, text, opts = {}) {
  const row = document.createElement("div");
  row.className = `row ${role}` + (opts.error ? " msg error" : "");
  row.innerHTML = `
    <div class="avatar">${role === "user" ? "Bạn" : "AI"}</div>
    <div>
      <div class="bubble">${role === "user" ? `<p>${escapeHtml(text).replace(/\n/g, "<br>")}</p>` : renderMarkdown(text)}</div>
      <div class="msg-actions">
        <span class="msg-time">${nowTime()}</span>
        <button class="copy-btn" type="button">Sao chép</button>
      </div>
    </div>`;
  row.querySelector(".copy-btn").addEventListener("click", async (e) => {
    try { await navigator.clipboard.writeText(text); e.target.textContent = "Đã chép ✓"; }
    catch { e.target.textContent = "Lỗi chép"; }
    setTimeout(() => (e.target.textContent = "Sao chép"), 1500);
  });
  els.messages.appendChild(row);
  scrollBottom();
  return row.querySelector(".bubble");
}
function setBubbleText(bubble, text) {
  bubble.innerHTML = renderMarkdown(text || "…");
  scrollBottom();
}
function scrollBottom() {
  requestAnimationFrame(() => (els.messages.scrollTop = els.messages.scrollHeight));
}
function showTyping() {
  const row = document.createElement("div");
  row.className = "row assistant"; row.id = "typingRow";
  row.innerHTML = `<div class="avatar">AI</div><div class="bubble"><span class="typing"><i></i><i></i><i></i></span></div>`;
  els.messages.appendChild(row); scrollBottom();
}
function hideTyping() { document.getElementById("typingRow")?.remove(); }
function setBusy(v) {
  busy = v;
  els.sendBtn.disabled = v;
  els.stopBtn.style.display = v ? "" : "none";
  els.input.placeholder = v ? "AI đang trả lời…" : "Nhập tin nhắn… (Enter để gửi, Shift+Enter để xuống dòng)";
}
function setStatus(text) { els.status.textContent = text; }

/* ---------- Cài đặt ---------- */
/* Phong cách trả lời: 3 mức cố định + 1 mức tùy chỉnh.
   BẢO MẬT: nguyên văn system prompt của từng mức CHỈ nằm phía máy chủ
   (server.js) — trình duyệt chỉ gửi lên tên mức phong cách, không chứa
   và không nhận về câu chữ của prompt nào cả. Lý do: lộ system prompt
   sẽ giúp người tấn công viết prompt injection/jailbreak được thiết kế
   riêng để vượt qua các quy tắc an toàn đặt trong prompt đó. */
const STYLE_KEYS = ["friendly", "professional", "direct", "custom"];
function applyStyle(style, save = true) {
  els.styleSelect.value = STYLE_KEYS.includes(style) ? style : "friendly";
  // Ô hướng dẫn tùy chỉnh chỉ hiện ở mức "custom"; nội dung của người dùng
  // chỉ là lớp bổ sung đứng SAU system prompt gốc phía máy chủ (xem server.js).
  els.customField.style.display = els.styleSelect.value === "custom" ? "" : "none";
  LS.set("style", els.styleSelect.value);
  if (save) saveSettings();
}
function setDeepThink(v, save = true) {
  deepThink = !!currentUser && !!v; // khách: luôn tắt, không gửi lên máy chủ
  els.deepThinkBtn.classList.toggle("active", deepThink);
  els.deepThinkBtn.classList.toggle("locked", !currentUser);
  els.deepThinkBtn.setAttribute("aria-pressed", String(deepThink));
  els.deepThinkBtn.title = currentUser
    ? "Suy luận sâu: cân nhắc kỹ lưỡng trước khi trả lời"
    : "Suy luận sâu — đăng nhập để sử dụng";
  LS.set("deepThink", deepThink ? "1" : "");
  if (save) saveSettings();
}
function setWebSearch(v, save = true) {
  webSearch = !!currentUser && !!v; // khách: luôn tắt — máy chủ cũng bỏ qua yêu cầu tìm kiếm của khách
  els.webSearchBtn.classList.toggle("active", webSearch);
  els.webSearchBtn.classList.toggle("locked", !currentUser);
  els.webSearchBtn.setAttribute("aria-pressed", String(webSearch));
  els.webSearchBtn.title = currentUser
    ? "Tìm kiếm trên web khi cần thông tin mới nhất"
    : "Tìm kiếm web — đăng nhập để sử dụng";
  LS.set("webSearch", webSearch ? "1" : "");
  if (save) saveSettings();
}
function currentModel() {
  // Chỉ các model có sẵn trong danh sách đã kiểm chứng — không nhận tên model tự nhập
  return els.modelSelect.value || "minimaxai/minimax-m3.1-flash";
}
/* Menu chọn model tùy biến (thay popup select gốc của trình duyệt):
   nút hiện tên model đang dùng, menu mở phía trên thanh công cụ, có dấu ✓ ở mục đang chọn.
   Giá trị vẫn lưu ở <select> ẩn bên dưới để toàn bộ logic cũ (đồng bộ máy chủ) giữ nguyên. */
function closeModelMenu() {
  els.modelMenu.style.display = "none";
  els.modelPickerBtn.setAttribute("aria-expanded", "false");
}
function buildModelMenu() {
  const sel = els.modelSelect;
  const opt = sel.options[sel.selectedIndex];
  els.modelPickerLabel.textContent = opt ? opt.textContent : "Model";
  els.modelMenu.innerHTML = "";
  [...sel.options].forEach((o) => {
    const selected = o.value === sel.value;
    const b = document.createElement("button");
    b.type = "button";
    b.className = "model-menu-item" + (selected ? " selected" : "");
    b.setAttribute("role", "option");
    b.setAttribute("aria-selected", String(selected));
    const label = document.createElement("span");
    label.textContent = o.textContent;
    const check = document.createElement("span");
    check.className = "model-check";
    check.textContent = selected ? "✓" : "";
    b.append(label, check);
    b.addEventListener("click", () => {
      sel.value = o.value;
      closeModelMenu();
      sel.dispatchEvent(new Event("input", { bubbles: true }));
      sel.dispatchEvent(new Event("change", { bubbles: true }));
    });
    els.modelMenu.appendChild(b);
  });
}
function syncModelPicker() {
  buildModelMenu();
}
function toggleModelMenu() {
  const willOpen = els.modelMenu.style.display === "none";
  if (willOpen) {
    syncModelPicker();
    els.modelMenu.style.display = "";
    els.modelPickerBtn.setAttribute("aria-expanded", "true");
  } else closeModelMenu();
}
function saveSettings() {
  LS.set("model", els.modelSelect.value);
  LS.set("style", els.styleSelect.value);
  LS.set("customInstruction", els.customInstruction.value);
  updateStatus();
  // Đồng bộ cài đặt lên server (full-stack), debounce 600ms — chỉ gửi tên mức phong cách, không gửi prompt
  if (backendOk && currentUser && !applyingRemote) {
    clearTimeout(settingsTimer);
    settingsTimer = setTimeout(() => {
      fetch("/api/settings", {
        method: "PUT", headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          model: currentModel(), style: els.styleSelect.value, deepThink: currentUser ? deepThink : false,
          webSearch: currentUser ? webSearch : false,
          customInstruction: els.customInstruction.value,
        }),
      }).catch(() => {});
    }, 600);
  }
}
function updateStatus() {
  setStatus(backendOk ? currentModel() : "Không kết nối được máy chủ");
}
function loadSettings() {
  sessionId = LS.get("sessionId", "");
  // Dọn các khoá cũ của bản gọi-thẳng/demo và prompt từng lưu ở trình duyệt
  ["apiKey", "connMode", "baseUrl", "demo", "system", "temp", "modelCustom"].forEach((k) => {
    try { localStorage.removeItem("nvchat_" + k); } catch {}
  });
  els.modelSelect.value = LS.get("model", "minimaxai/minimax-m3.1-flash");
  els.customInstruction.value = LS.get("customInstruction", "");
  setWebSearch(LS.get("webSearch", "") === "1", false);
  setDeepThink(LS.get("deepThink", "") === "1", false);
  applyStyle(LS.get("style", "friendly"), false);
  syncModelPicker();
  saveSettings();
}
["modelSelect", "styleSelect", "customInstruction"]
  .forEach((id) => els[id]
    .addEventListener("input", () => {
      if (id === "styleSelect") { applyStyle(els.styleSelect.value); return; }
      if (id === "modelSelect") syncModelPicker();
      saveSettings();
    }));
els.styleSelect.addEventListener("change", () => applyStyle(els.styleSelect.value));

/* Không còn chế độ demo chạy ở trình duyệt: mọi câu trả lời đều do model
   sinh ra ở phía máy chủ rồi trả về (đúng quy trình đã yêu cầu). */

/* ---------- Gọi NVIDIA API (streaming) ---------- */
/* Trình duyệt KHÔNG gọi thẳng NVIDIA và không chứa API key:
   mọi tin nhắn đều đi qua máy chủ Node (callBackendStream bên dưới). */

async function throwIfError(res) {
  if (!res.ok) {
    let detail = "";
    try { const j = await res.json(); detail = j.detail || j.error?.message || j.message || JSON.stringify(j); }
    catch { detail = await res.text().catch(() => ""); }
    throw new Error(`HTTP ${res.status}${detail ? " — " + detail.slice(0, 300) : ""}`);
  }
}

async function readEventStream(res, bubble, onFirstDelta, onReasoning) {
  if (!res.body) { // trình duyệt cũ / proxy không stream được
    const j = await res.json();
    return j.choices?.[0]?.message?.content || "(Model không trả về nội dung)";
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "", full = "", reasoningFull = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    const lines = buf.split("\n");
    buf = lines.pop();
    for (const line of lines) {
      const t = line.trim();
      if (!t.startsWith("data:")) continue;
      const data = t.slice(5).trim();
      if (data === "[DONE]") continue;
      try {
        const deltaObj = JSON.parse(data).choices?.[0]?.delta || {};
        const reasoningDelta = deltaObj.reasoning_content || deltaObj.reasoning || "";
        if (reasoningDelta) {
          reasoningFull += reasoningDelta;
          if (onReasoning) onReasoning(reasoningFull);
        }
        const delta = deltaObj.content || "";
        if (delta) { if (!full && onFirstDelta) onFirstDelta(); full += delta; setBubbleText(bubble, full); }
      } catch {}
    }
  }
  return full || "(Model không trả về nội dung)";
}

/* ---------- Đính kèm ảnh / tài liệu (nút +) ----------
   Ảnh: thu nhỏ tối đa 1568px rồi gửi dạng data URL (model thị giác nào hỗ trợ image_url).
   Tài liệu text: đọc chữ ngay tại trình duyệt, gửi kèm theo tin nhắn qua máy chủ.
   PDF: gửi bản gốc (base64) lên máy chủ — máy chủ trích xuất chữ rồi đưa vào ngữ cảnh. */
const MAX_FILES = 5;
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const TEXT_EXTS = ["txt", "md", "csv", "json", "log", "js", "ts", "tsx", "jsx", "py", "java", "c", "h", "cpp", "html", "css", "xml", "yaml", "yml", "tex", "rtf", "ini", "toml", "sh"];
function formatSize(bytes) {
  if (!bytes) return "0 B";
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / 1024 / 1024).toFixed(1) + " MB";
}
function extOf(name) { const m = String(name).toLowerCase().match(/\.([a-z0-9]+)$/); return m ? m[1] : ""; }
function classifyFile(file) {
  if (file.type.startsWith("image/")) return "image";
  const ext = extOf(file.name);
  if (file.type === "application/pdf" || ext === "pdf") return "pdf";
  if (file.type.startsWith("text/") || TEXT_EXTS.includes(ext) ||
      ["application/json", "application/xml", "application/javascript"].includes(file.type)) return "text";
  return null;
}
function fileToDataUrl(file) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = rej;
    r.readAsDataURL(file);
  });
}
async function imageToDataUrl(file) {
  if (file.type === "image/gif") return fileToDataUrl(file); // giữ ảnh động nguyên bản
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i); i.onerror = rej; i.src = url;
    });
    const max = 1568;
    if (file.size <= 400_000 && img.naturalWidth <= max && img.naturalHeight <= max)
      return await fileToDataUrl(file); // ảnh nhỏ: giữ nguyên chất lượng
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(img.naturalWidth * scale));
    c.height = Math.max(1, Math.round(img.naturalHeight * scale));
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.85);
  } catch { return fileToDataUrl(file); }
  finally { URL.revokeObjectURL(url); }
}
function arrayBufferToBase64(buf) {
  const bytes = new Uint8Array(buf);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000)
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
async function addFiles(list) {
  const rejected = [];
  for (const file of [...list]) {
    if (attachedFiles.length >= MAX_FILES) { rejected.push(`“${file.name}”: đã đạt tối đa ${MAX_FILES} file`); continue; }
    if (file.size > MAX_FILE_SIZE) { rejected.push(`“${file.name}”: quá lớn (${formatSize(file.size)}, tối đa 10MB/file)`); continue; }
    const kind = classifyFile(file);
    if (!kind) { rejected.push(`“${file.name}”: định dạng chưa hỗ trợ (chỉ nhận ảnh, PDF và tài liệu text)`); continue; }
    try {
      const item = { name: file.name, type: file.type || "", size: file.size, kind };
      if (kind === "image") item.dataUrl = await imageToDataUrl(file);
      else if (kind === "pdf") item.dataBase64 = arrayBufferToBase64(await file.arrayBuffer());
      else item.text = (await file.text()).slice(0, 60000);
      attachedFiles.push(item);
    } catch { rejected.push(`“${file.name}”: không đọc được file`); }
  }
  renderAttachPreview();
  if (rejected.length)
    addMessage("assistant", "Không thêm được một số file:\n" + rejected.map((r) => "- " + r).join("\n"), { error: true });
}
function renderAttachPreview() {
  els.attachPreview.innerHTML = "";
  attachedFiles.forEach((a, i) => {
    const chip = document.createElement("div");
    chip.className = "attach-chip";
    if (a.kind === "image" && a.dataUrl) {
      const img = document.createElement("img");
      img.className = "attach-thumb"; img.src = a.dataUrl; img.alt = a.name;
      chip.appendChild(img);
    } else {
      const badge = document.createElement("span");
      badge.className = "attach-doc";
      badge.textContent = (extOf(a.name) || "file").toUpperCase().slice(0, 4);
      chip.appendChild(badge);
    }
    const meta = document.createElement("div");
    meta.className = "attach-meta";
    const nm = document.createElement("span");
    nm.className = "attach-name"; nm.textContent = a.name; nm.title = a.name;
    const sz = document.createElement("span");
    sz.className = "attach-size"; sz.textContent = formatSize(a.size) + (a.kind === "image" ? " · ảnh" : a.kind === "pdf" ? " · PDF" : " · tài liệu");
    meta.append(nm, sz);
    const rm = document.createElement("button");
    rm.type = "button"; rm.className = "attach-remove"; rm.textContent = "×";
    rm.title = "Bỏ file này";
    rm.addEventListener("click", () => { attachedFiles.splice(i, 1); renderAttachPreview(); });
    chip.append(meta, rm);
    els.attachPreview.appendChild(chip);
  });
}
function clearAttachments() { attachedFiles = []; renderAttachPreview(); }
function serializeAttachment(a) {
  const o = { name: a.name, type: a.type, size: a.size, kind: a.kind };
  if (a.dataUrl) o.dataUrl = a.dataUrl;
  if (a.text !== undefined) o.text = a.text;
  if (a.dataBase64) o.dataBase64 = a.dataBase64;
  return o;
}

/* Quy trình bắt buộc: trình duyệt -> máy chủ Node (/api/chat/stream)
   -> máy chủ gọi model NVIDIA bằng key trong .env -> stream ngược về.
   Trình duyệt không gửi kèm API key nào cả. */
async function callBackendStream(bubble, text, attachments = []) {
  const headers = authHeaders({ "Content-Type": "application/json", Accept: "text/event-stream" });
  // Phần suy luận (nếu model gửi reasoning_content): hiện dạng thu gọn phía trên câu trả lời
  let reasoningEl = null, contentStarted = false;
  const onReasoning = (reasoningText) => {
    if (!reasoningEl) {
      reasoningEl = document.createElement("details");
      reasoningEl.className = "reasoning-box";
      reasoningEl.innerHTML = "<summary>Suy luận sâu</summary><pre class=\"reasoning-body\"></pre>";
      bubble.parentElement?.insertBefore(reasoningEl, bubble);
    }
    reasoningEl.querySelector(".reasoning-body").textContent = reasoningText.slice(-6000);
    if (!contentStarted) reasoningEl.open = true;
  };
  const res = await fetch(`${location.origin}/api/chat/stream`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      sessionId, message: text, attachments,
      model: currentModel(), style: els.styleSelect.value,
      deepThink: currentUser ? deepThink : false,
      webSearch: currentUser ? webSearch : false,
      customInstruction: els.styleSelect.value === "custom" ? els.customInstruction.value : "",
      history: currentUser ? undefined : apiHistory.slice(0, -1).slice(-20), // khách: ngữ cảnh gửi kèm, máy chủ không lưu
    }),
    signal: abortCtl.signal,
  });
  await throwIfError(res);
  return readEventStream(res, bubble, () => {
    contentStarted = true;
    if (reasoningEl) reasoningEl.open = false;
  }, onReasoning);
}

/* Nút "Thử lại" dưới bong bóng lỗi — gửi lại đúng tin nhắn và file đính kèm vừa rồi */
function addRetryButton(bubble, text, attachments) {
  const wrap = bubble.parentElement;
  if (!wrap) return;
  const actions = wrap.querySelector(".msg-actions") || wrap;
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "retry-btn";
  btn.textContent = "Thử lại";
  btn.addEventListener("click", () => {
    bubble.closest(".row")?.remove();
    handleSend(text, attachments);
  });
  actions.appendChild(btn);
}

async function handleSend(text, attachments = []) {
  if (busy || (!text.trim() && !attachments.length)) return;
  const displayText = text + (attachments.length
    ? `\n[Đính kèm: ${attachments.map((a) => a.name).join(", ")}]` : "");
  addMessage("user", displayText);
  apiHistory.push({ role: "user", content: displayText });
  renderSuggestions(false);
  await ensureSession();
  setBusy(true);
  showTyping();
  abortCtl = new AbortController();

  try {
    if (!backendOk) {
      hideTyping();
      const msg = "Không kết nối được máy chủ. Vui lòng thử lại sau.";
      setBubbleText(addMessage("assistant", msg, { error: true }), msg);
      apiHistory.pop();
      document.body.classList.add("sidebar-open");
      return;
    }
    hideTyping();
    const bubble = addMessage("assistant", "…");
    const reply = await callBackendStream(bubble, text, attachments);
    setBubbleText(bubble, reply);
    apiHistory.push({ role: "assistant", content: reply });
    loadSessions(); // máy chủ đã lưu cả hai tin: làm mới danh sách đoạn chat
    setStatus(currentModel());
  } catch (err) {
    hideTyping();
    // Thông báo lỗi kiểu ChatGPT: ngắn gọn cho người dùng cuối,
    // không lộ mã HTTP, ID tài khoản hay chi tiết kỹ thuật phía máy chủ.
    const detail = String(err.message || "");
    let msg;
    if (err.name === "AbortError") msg = "Đã dừng tạo câu trả lời.";
    else if (/unsafe_custom_instruction/.test(detail)) msg = "Hướng dẫn tùy chỉnh chứa nội dung không phù hợp. Vui lòng sửa lại rồi thử.";
    else if (/422|media could not be screened/i.test(detail)) msg = "Model không nhận được ảnh này. Bạn hãy thử ảnh khác, hoặc chọn một model có khả năng xem ảnh rồi thử lại.";
    else if (/429/.test(detail)) msg = "Hệ thống đang bận. Vui lòng thử lại sau ít phút.";
    else if (/503|no_api_key/.test(detail)) msg = "Chatbot hiện chưa sẵn sàng. Vui lòng thử lại sau.";
    else if (/410|404|model_not_allowed/.test(detail)) msg = "Rất tiếc, model hiện không khả dụng. Bạn hãy chọn một model khác rồi thử lại.";
    else if (/Failed to fetch|NetworkError|Load failed/.test(detail)) msg = "Không kết nối được máy chủ. Vui lòng kiểm tra lại đường truyền rồi thử lại.";
    else msg = "Đã xảy ra lỗi khi tạo phản hồi. Vui lòng thử lại sau ít phút.";
    const bubble = addMessage("assistant", msg, { error: err.name !== "AbortError" });
    setBubbleText(bubble, msg);
    if (err.name !== "AbortError") {
      apiHistory.pop();
      addRetryButton(bubble, text, attachments);
    }
  } finally {
    setBusy(false);
    els.input.focus();
  }
}

/* ---------- Full-stack: đoạn chat trên server (SQLite) ---------- */
/* Mọi tin nhắn đều do máy chủ lưu (xem /api/chat/stream) — frontend không tự lưu hộ nữa. */
async function ensureSession() {
  if (!backendOk || !currentUser || sessionId) return; // khách vãng lai: không tạo/lưu đoạn chat
  try {
    const res = await fetch("/api/sessions", {
      method: "POST", headers: authHeaders({ "Content-Type": "application/json" }), body: "{}",
    });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const s = await res.json();
    sessionId = s.id; LS.set("sessionId", sessionId);
    loadSessions();
  } catch { backendOk = false; updateStatus(); }
}
async function loadSessions() {
  if (!backendOk) return;
  if (!currentUser) { renderSessionList([]); return; }
  try {
    const j = await (await fetch("/api/sessions", { headers: authHeaders() })).json();
    renderSessionList(j.sessions || []);
  } catch {}
}
function renderSessionList(sessions) {
  lastSessions = sessions;
  els.sessionList.innerHTML = "";
  if (!currentUser) { // khách: tính năng lưu lịch sử chỉ dành cho tài khoản
    const p = document.createElement("p");
    p.className = "note";
    p.textContent = "Đăng nhập để lưu đoạn chat và xem lại lịch sử ở đây. Hiện bạn đang chat ở chế độ khách, cuộc trò chuyện sẽ không được lưu.";
    const b = document.createElement("button");
    b.type = "button"; b.className = "btn btn-primary btn-sm"; b.textContent = "Đăng nhập";
    b.addEventListener("click", () => openAuthModal("login"));
    els.sessionList.append(p, b);
    return;
  }
  if (!sessions.length) {
    const p = document.createElement("p");
    p.className = "note";
    p.textContent = "Chưa có đoạn chat nào trên server. Gửi tin nhắn đầu tiên để tạo đoạn chat.";
    els.sessionList.appendChild(p);
    return;
  }
  for (const s of sessions) {
    const item = document.createElement("div");
    item.className = "session-item" + (s.id === sessionId ? " active" : "");
    const open = document.createElement("button");
    open.type = "button"; open.className = "s-open";
    const title = document.createElement("span");
    title.className = "s-title"; title.textContent = s.title || "Đoạn chat mới";
    const meta = document.createElement("span");
    meta.className = "s-meta";
    const when = s.updated_at ? new Date(s.updated_at).toLocaleString("vi-VN") : "";
    meta.textContent = `${s.message_count || 0} tin nhắn${when ? " · " + when : ""}${s.last_message ? " · " + s.last_message : ""}`;
    open.append(title, meta);
    open.addEventListener("click", () => openSession(s.id));
    const del = document.createElement("button");
    del.type = "button"; del.className = "session-del"; del.textContent = "🗑";
    del.title = "Xoá đoạn chat này";
    del.addEventListener("click", (e) => { e.stopPropagation(); deleteSession(s.id); });
    item.append(open, del);
    els.sessionList.appendChild(item);
  }
}
function resetChatUI() {
  apiHistory = [];
  clearAttachments();
  els.messages.innerHTML = "";
  renderSuggestions(true);
}
async function openSession(id) {
  if (busy) return;
  try {
    const res = await fetch(`/api/sessions/${id}`, { headers: authHeaders() });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const j = await res.json();
    sessionId = id; LS.set("sessionId", id);
    apiHistory = [];
    els.messages.innerHTML = "";
    for (const m of j.messages || []) {
      addMessage(m.role, m.content);
      apiHistory.push({ role: m.role, content: m.content });
    }
    renderSuggestions(!apiHistory.length);
    renderSessionList(lastSessions);
    document.body.classList.remove("sidebar-open");
    setStatus(`Đang mở đoạn chat đã lưu · ${currentModel()}`);
  } catch {
    sessionId = ""; LS.set("sessionId", "");
    setStatus("Không tải được đoạn chat — có thể đã bị xoá trên server");
    loadSessions();
  }
}
async function deleteSession(id) {
  try { await fetch(`/api/sessions/${id}`, { method: "DELETE", headers: authHeaders() }); } catch {}
  if (id === sessionId) {
    sessionId = ""; LS.set("sessionId", "");
    resetChatUI();
  }
  loadSessions();
}
async function loadServerSettings() {
  if (!currentUser) return; // cài đặt phía máy chủ chỉ dành cho tài khoản đã đăng nhập
  try {
    const res = await fetch("/api/settings", { headers: authHeaders() });
    if (!res.ok) return;
    const s = await res.json();
    serverHasKey = !!s.hasServerKey;
    applyingRemote = true;
    if (s.model) {
      if ([...els.modelSelect.options].some((o) => o.value === s.model)) els.modelSelect.value = s.model;
      else {
        // Model đã lưu không còn trong danh sách đã kiểm chứng: rơi về mặc định thay vì giữ model chết
        els.modelSelect.value = [...els.modelSelect.options].some((o) => o.value === "minimaxai/minimax-m3.1-flash")
          ? "minimaxai/minimax-m3.1-flash" : (els.modelSelect.options[0]?.value || "");
      }
    }
    if (s.customInstruction != null) {
      els.customInstruction.value = s.customInstruction;
      LS.set("customInstruction", s.customInstruction);
    }
    if (s.deepThink !== undefined) setDeepThink(s.deepThink, false);
    if (s.webSearch !== undefined) setWebSearch(s.webSearch, false);
    if (s.style) applyStyle(s.style, false);
    syncModelPicker();
    saveSettings();
    applyingRemote = false;
  } catch { applyingRemote = false; }
}
/* ---------- Đăng ký / Đăng nhập (tên đăng nhập + mật khẩu) ----------
   Kiểm tra hợp lệ áp dụng CẢ Ở TRÌNH DUYỆT (cho tiện người dùng) LẪN MÁY CHỦ
   (nguồn sự thật — gọi API trực tiếp cũng không bỏ qua được).
   Mặc định khách vẫn chat được nhưng không lưu; đăng nhập mới lưu lịch sử,
   đồng bộ cài đặt và lưu file đính kèm theo tài khoản. */
function authHeaders(extra = {}) {
  return authToken ? { Authorization: `Bearer ${authToken}`, ...extra } : extra;
}
const USERNAME_RE = /^[A-Za-z0-9_.-]{3,32}$/;
function validUsername(u) { return USERNAME_RE.test(u); }
function validPassword(p, u) {
  return typeof p === "string" && p.length >= 8 && p.length <= 128 &&
    p.trim().length > 0 && p !== u;
}
function updateAuthUI() {
  const logged = !!currentUser;
  els.authBtn.style.display = logged ? "none" : "";
  els.logoutBtn.style.display = logged ? "" : "none";
  els.userChip.style.display = logged ? "" : "none";
  if (logged) {
    els.userChip.textContent = currentUser.username;
    els.userChip.title = currentUser.username;
  }
  // Mục "Code" là một trang HTML riêng (/code.html) cùng origin — đăng nhập dùng chung localStorage nên không cần token trên URL
  setDeepThink(deepThink, false); // khách luôn tắt suy luận sâu; đăng nhập mới giữ trạng thái đã lưu
  setWebSearch(webSearch, false); // khách luôn tắt tìm kiếm web; đăng nhập mới giữ trạng thái đã lưu
}
function showAuthError(msg) {
  els.authError.textContent = msg;
  els.authError.style.display = msg ? "" : "none";
}
function openAuthModal(mode = "login") {
  authMode = mode;
  els.authTitle.textContent = mode === "register" ? "Đăng ký tài khoản" : "Đăng nhập";
  els.authSubmit.textContent = mode === "register" ? "Đăng ký" : "Đăng nhập";
  els.tabLogin.className = "btn auth-tab " + (mode === "login" ? "btn-primary" : "btn-ghost");
  els.tabRegister.className = "btn auth-tab " + (mode === "register" ? "btn-primary" : "btn-ghost");
  els.authPassword.setAttribute("autocomplete", mode === "register" ? "new-password" : "current-password");
  showAuthError("");
  els.authModal.style.display = "flex";
  els.authUsername.focus();
}
function closeAuthModal() { els.authModal.style.display = "none"; }
async function authRequest(path, body) {
  const res = await fetch(path, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  let j = {};
  try { j = await res.json(); } catch {}
  if (!res.ok) {
    const e = new Error(j.detail || "");
    e.status = res.status;
    e.code = j.code || "";
    throw e;
  }
  return j;
}
async function setAuth(data) {
  authToken = data.token;
  currentUser = data.user;
  LS.set("authToken", authToken);
  LS.set("currentUser", JSON.stringify(currentUser));
  sessionId = "";
  LS.set("sessionId", "");
  updateAuthUI();
  closeAuthModal();
  resetChatUI(); // bắt đầu sạch ở tài khoản vừa đăng nhập, không mang theo chat khách cũ
  await loadServerSettings();
  await loadSessions();
  updateStatus();
}
async function logout() {
  try { if (authToken) await fetch("/api/auth/logout", { method: "POST", headers: authHeaders() }); } catch {}
  authToken = "";
  currentUser = null;
  try { localStorage.removeItem("nvchat_authToken"); localStorage.removeItem("nvchat_currentUser"); } catch {}
  sessionId = "";
  LS.set("sessionId", "");
  updateAuthUI();
  resetChatUI();
  renderSessionList([]);
  updateStatus();
}
async function validateTokenOnLoad() {
  if (!authToken) return;
  try {
    const res = await fetch("/api/auth/me", { headers: authHeaders() });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const j = await res.json();
    currentUser = j.user;
    LS.set("currentUser", JSON.stringify(currentUser));
  } catch {
    authToken = "";
    currentUser = null;
    try { localStorage.removeItem("nvchat_authToken"); localStorage.removeItem("nvchat_currentUser"); } catch {}
  }
}

async function initBackend() {
  if (!/^https?:$/.test(location.protocol)) { updateStatus(); return; }
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 3000);
  try {
    const res = await fetch("/api/health", { signal: ctl.signal });
    clearTimeout(timer);
    if (!res.ok) throw new Error("HTTP " + res.status);
    const h = await res.json();
    backendOk = true;
    serverHasKey = !!h.hasServerKey;
    await validateTokenOnLoad();
    updateAuthUI();
    await loadModelListFromServer();
    if (currentUser) {
      await loadServerSettings();
      await loadSessions();
      if (sessionId) await openSession(sessionId);
    } else {
      renderSessionList([]);
    }
  } catch { backendOk = false; }
  updateStatus();
}

/* ---------- Gợi ý mở đầu ---------- */
function renderSuggestions(show = true) {
  els.suggestions.innerHTML = "";
  if (!show) return;
  for (const s of SUGGESTIONS) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "chip"; b.textContent = s;
    b.addEventListener("click", () => { els.input.value = s; submit(); });
    els.suggestions.appendChild(b);
  }
}

/* ---------- Danh sách model: chỉ hiển thị model ĐÃ ĐƯỢC MÁY CHỦ KIỂM CHỨNG chạy được ---------- */
function applyModelList(ids) {
  const list = [...new Set((ids || []).filter(Boolean))].filter((id) => id !== "auto");
  if (!list.length) return;
  const prev = els.modelSelect.value || "";
  const saved = LS.get("model", "");
  els.modelSelect.innerHTML = "";
  const autoOpt = document.createElement("option");
  autoOpt.value = "auto";
  autoOpt.textContent = "Tự động (Auto)";
  els.modelSelect.appendChild(autoOpt);
  for (const id of list) {
    const o = document.createElement("option");
    o.value = id;
    o.textContent = id;
    els.modelSelect.appendChild(o);
  }
  let next;
  if (prev === "auto" || saved === "auto") next = "auto";
  else if (list.includes(prev)) next = prev;
  else if (saved && list.includes(saved)) next = saved;
  else if (!prev && !saved) next = "auto"; // chưa lưu model cụ thể nào: mặc định tự động
  else next = list.includes("minimaxai/minimax-m3.1-flash") ? "minimaxai/minimax-m3.1-flash" : (list[0] || "auto");
  els.modelSelect.value = next;
  syncModelPicker();
}
async function loadModelListFromServer() {
  try {
    const res = await fetch(`${location.origin}/api/models`);
    if (!res.ok) return;
    const json = await res.json();
    applyModelList((json.data || []).map((m) => m.id));
  } catch {}
}
async function fetchModels() {
  const btn = $("#fetchModelsBtn");
  if (!currentUser) { openAuthModal("login"); return; } // kiểm tra toàn bộ model tốn quota của máy chủ: chỉ tài khoản
  const oldText = btn.textContent;
  btn.disabled = true; btn.textContent = "…";
  btn.title = "Đang kiểm tra từng model, vui lòng chờ…";
  try {
    const res = await fetch(`${location.origin}/api/models/probe`, { method: "POST", headers: authHeaders() });
    if (res.status === 401) { openAuthModal("login"); return; }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const rec = await res.json();
    applyModelList(rec.working || []);
    saveSettings();
    setStatus(currentModel());
    addMessage("assistant", `Đã kiểm tra **${rec.total}** model: **${(rec.working || []).length} model** gọi được và trả lời được đã được đưa vào danh sách. Các model lỗi đã được loại bỏ.`);
  } catch (err) {
    setStatus("Không tải được danh sách model");
    const msg = "Không kiểm tra được danh sách model lúc này. Vui lòng thử lại sau.";
    setBubbleText(addMessage("assistant", msg, { error: true }), msg);
  } finally {
    btn.disabled = false; btn.textContent = oldText;
    btn.title = "Cập nhật danh sách model mới nhất từ NVIDIA";
  }
}
$("#fetchModelsBtn").addEventListener("click", fetchModels);
els.modelPickerBtn.addEventListener("click", (e) => { e.stopPropagation(); toggleModelMenu(); });
document.addEventListener("click", (e) => {
  if (!els.modelPicker.contains(e.target)) closeModelMenu();
});
document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeModelMenu(); });

/* ---------- Sự kiện ---------- */
function submit() {
  const text = els.input.value.trim();
  if (!text && !attachedFiles.length) return;
  const files = attachedFiles.map(serializeAttachment);
  clearAttachments();
  els.input.value = ""; autoGrow();
  handleSend(text || "Hãy xem các file đính kèm và cho tôi biết nội dung của chúng.", files);
}
els.form.addEventListener("submit", (e) => { e.preventDefault(); submit(); });
els.input.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); }
});
function autoGrow() {
  els.input.style.height = "auto";
  els.input.style.height = Math.min(els.input.scrollHeight, 160) + "px";
}
els.input.addEventListener("input", autoGrow);
els.stopBtn.addEventListener("click", () => abortCtl?.abort());

/* Nút + đính kèm file, dán từ clipboard, kéo-thả file vào trang */
els.attachBtn.addEventListener("click", () => els.fileInput.click());
els.fileInput.addEventListener("change", () => {
  addFiles(els.fileInput.files);
  els.fileInput.value = "";
});
document.addEventListener("paste", (e) => {
  const files = e.clipboardData?.files;
  if (files?.length) { e.preventDefault(); addFiles(files); }
});
window.addEventListener("dragover", (e) => e.preventDefault());
window.addEventListener("drop", (e) => {
  if (e.dataTransfer?.files?.length) { e.preventDefault(); addFiles(e.dataTransfer.files); }
});

$("#clearBtn").addEventListener("click", async () => {
  if (backendOk && sessionId) await deleteSession(sessionId); // xoá cả trên server DB
  else {
    apiHistory = [];
    els.messages.innerHTML = "";
    renderSuggestions(true);
  }
});
els.newChatBtn.addEventListener("click", () => {
  sessionId = "";
  LS.set("sessionId", "");
  resetChatUI();
  renderSessionList(lastSessions);
  els.input.focus();
});
/* Đăng nhập / Đăng ký / Đăng xuất */
els.authBtn.addEventListener("click", () => openAuthModal("login"));
els.deepThinkBtn.addEventListener("click", () => {
  if (!currentUser) { openAuthModal("login"); return; } // suy luận sâu: chỉ dành cho tài khoản đã đăng nhập
  setDeepThink(!deepThink);
});
els.webSearchBtn.addEventListener("click", () => {
  if (!currentUser) { openAuthModal("login"); return; } // tìm kiếm web: chỉ dành cho tài khoản đã đăng nhập
  setWebSearch(!webSearch);
});
els.logoutBtn.addEventListener("click", logout);
els.authClose.addEventListener("click", closeAuthModal);
els.authModal.addEventListener("click", (e) => { if (e.target === els.authModal) closeAuthModal(); });
els.tabLogin.addEventListener("click", () => openAuthModal("login"));
els.tabRegister.addEventListener("click", () => openAuthModal("register"));
els.authForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const username = els.authUsername.value.trim();
  const password = els.authPassword.value;
  showAuthError("");
  // Kiểm tra phía trình duyệt cho tiện — máy chủ vẫn kiểm tra lại độc lập khi nhận API
  if (!validUsername(username) || !validPassword(password, username)) {
    showAuthError("Tên đăng nhập từ 3–32 ký tự (chữ, số, dấu . _ -), mật khẩu từ 8 ký tự trở lên và không trùng tên đăng nhập.");
    return;
  }
  els.authSubmit.disabled = true;
  try {
    const data = await authRequest(authMode === "register" ? "/api/auth/register" : "/api/auth/login", { username, password });
    els.authPassword.value = "";
    await setAuth(data);
  } catch (err) {
    let msg = "Không đăng nhập được lúc này. Vui lòng thử lại sau.";
    if (authMode === "register" && err.status === 409) msg = "Tên đăng nhập này đã tồn tại. Vui lòng chọn tên khác.";
    else if (authMode === "login" && err.status === 401) msg = "Tên đăng nhập hoặc mật khẩu không đúng.";
    else if (err.status === 400) msg = "Tên đăng nhập từ 3–32 ký tự (chữ, số, dấu . _ -), mật khẩu từ 8 ký tự trở lên và không trùng tên đăng nhập.";
    showAuthError(msg);
  } finally {
    els.authSubmit.disabled = false;
  }
});
$("#exportBtn").addEventListener("click", () => {
  const all = [...els.messages.querySelectorAll(".row")].map((r) => {
    const who = r.classList.contains("user") ? "Bạn" : "AI";
    return `${who}: ${r.querySelector(".bubble").innerText}`;
  }).join("\n\n");
  const blob = new Blob([all || "(trống)"], { type: "text/plain;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "chatbot-history.txt"; a.click();
  URL.revokeObjectURL(a.href);
});
$("#menuBtn").addEventListener("click", () => document.body.classList.toggle("sidebar-open"));
$("#overlay").addEventListener("click", () => document.body.classList.remove("sidebar-open"));
$("#themeBtn").addEventListener("click", () => {
  const light = document.body.classList.toggle("light");
  LS.set("theme", light ? "light" : "dark");
});

/* ---------- Khởi tạo ---------- */
loadSettings();
updateAuthUI();
if (LS.get("theme", "dark") === "light") document.body.classList.add("light");
renderSuggestions(true);
els.input.focus();
initBackend(); // kết nối server Node, tải cài đặt + danh sách đoạn chat đã lưu
