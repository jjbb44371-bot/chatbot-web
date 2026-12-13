"use strict";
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
      codeCurrentUser = data.user || { username };
      storeUser(codeCurrentUser);
      loginPassword.value = "";
      enterWorkbench(codeCurrentUser);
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
