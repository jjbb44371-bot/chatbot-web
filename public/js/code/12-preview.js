"use strict";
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
    } else if (ev.kind === "goal_marker") {
      if (typeof updateGoalChip === "function") updateGoalChip(ev.payload || {});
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
    renderCodeSessionList();
    setCodeStatus("Sẵn sàng");
  } catch (e) {
    appendErrorBubble("Không kết nối được máy chủ. Vui lòng kiểm tra lại đường truyền rồi thử lại.");
  }
}

newSessionBtn.addEventListener("click", async () => {
  await stopStreaming();
  currentSessionId = null;
  resetTimelineState();
  renderCodeSessionList();
  closeSessionsOnMobile();
  setCodeStatus("Sẵn sàng");
  taskInput.focus();
});
