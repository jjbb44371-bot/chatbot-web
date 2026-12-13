"use strict";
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
  codeCurrentUser = null;
  try {
    localStorage.removeItem("nvchat_authToken");
    localStorage.removeItem("nvchat_currentUser");
  } catch (e) {}
}

function setCodeStatus(text) {
  if (statusText) statusText.textContent = text;
}

function scrollTimeline() {
  timeline.scrollTop = timeline.scrollHeight;
}

function codeEscapeHtml(s) {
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
