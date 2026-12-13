"use strict";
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
  parts.bubble.innerHTML = codeEscapeHtml(String(text)).replace(/\r\n?/g, "\n").replace(/\n/g, "<br>");
  scrollTimeline();
}

function appendAssistantText(text) {
  const parts = createBubbleRow("assistant");
  parts.bubble.innerHTML = codeRenderMarkdown(String(text || ""));
  scrollTimeline();
}

function appendErrorBubble(message) {
  const parts = createBubbleRow("assistant");
  parts.row.className = "msg-row msg error";
  parts.row.querySelector(".avatar").textContent = "!";
  parts.bubble.innerHTML = codeEscapeHtml(String(message)).replace(/\r\n?/g, "\n").replace(/\n/g, "<br>");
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
  assistantBubble.bubble.innerHTML = codeRenderMarkdown(assistantBubble.text);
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
