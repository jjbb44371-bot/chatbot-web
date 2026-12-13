"use strict";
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
        codeCurrentUser = user;
        storeUser(user);
      }
    }
    if (fragToken || fragUser)
      history.replaceState(null, "", location.pathname + location.search);
  } catch (e) {}
}

function checkHealth() {
  fetch("/api/health")
    .then((res) => setCodeStatus(res.ok ? "Đã kết nối — hãy đăng nhập để bắt đầu" : "Chưa đăng nhập"))
    .catch(() => setCodeStatus("Không kết nối được máy chủ"));
}

async function init() {
  readFragmentAuth();
  codeLoadSettings();
  syncModeWarning();
  if (!token) {
    showLoginView();
    checkHealth();
    return;
  }
  setCodeStatus("Đang kết nối…");
  try {
    const res = await fetch("/api/auth/me", {
      headers: { Authorization: "Bearer " + token },
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      const user = data.user || codeCurrentUser || { username: "" };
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
