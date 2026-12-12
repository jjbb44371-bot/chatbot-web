"use strict";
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
