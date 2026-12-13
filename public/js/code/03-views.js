"use strict";
/* ---------- Hiển thị khung đăng nhập / bàn làm việc ---------- */

function showLoginView() {
  workbenchView.style.display = "none";
  loginView.style.display = "";
  userChip.style.display = "none";
  logoutBtn.style.display = "none";
  setCodeStatus("Chưa đăng nhập");
}

function showWorkbenchView() {
  loginView.style.display = "none";
  workbenchView.style.display = "";
  userChip.style.display = "";
  logoutBtn.style.display = "";
  userChip.textContent = (codeCurrentUser && codeCurrentUser.username) || "";
  setCodeStatus("Sẵn sàng");
}

function enterWorkbench(user) {
  if (typeof user === "string") codeCurrentUser = { username: user };
  else if (user && typeof user === "object") codeCurrentUser = user;
  if (codeCurrentUser && codeCurrentUser.username) storeUser(codeCurrentUser);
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
