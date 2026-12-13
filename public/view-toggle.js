"use strict";
/* Nút gạt chuyển chế độ Chat/Code trên đỉnh trang hợp nhất: cả hai giao
   diện nằm trong cùng một trang, gạt là đổi chế độ tại chỗ (không điều
   hướng sang trang khác, không tải lại — phiên chat và phiên code đang
   chạy không bị gián đoạn). Vuốt ngang trên thanh gạt cũng chuyển được. */
(function () {
  const chatBtn = document.getElementById("viewChatBtn");
  const codeBtn = document.getElementById("viewCodeBtn");
  const knob = document.getElementById("viewKnob");
  const switchEl = document.getElementById("viewSwitch");
  const chatRoot = document.getElementById("chatAppRoot");
  const codeView = document.getElementById("codeView");
  if (!chatBtn || !codeBtn || !codeView) return;

  let mode = "chat";
  function setView(next) {
    mode = next === "code" ? "code" : "chat";
    const isCode = mode === "code";
    chatBtn.classList.toggle("is-active", !isCode);
    codeBtn.classList.toggle("is-active", isCode);
    chatBtn.setAttribute("aria-selected", String(!isCode));
    codeBtn.setAttribute("aria-selected", String(isCode));
    if (knob) knob.style.transform = isCode ? "translateX(100%)" : "translateX(0)";
    codeView.hidden = !isCode;
    if (chatRoot) chatRoot.style.display = isCode ? "none" : "";
    if (isCode) {
      /* Hai giao diện dùng chung một token đăng nhập lưu ở localStorage;
         đồng bộ biến token của phía code khi gạt sang (đăng nhập ở phía
         chat không tự cập nhật biến của phía code nếu không gạt lại). */
      try { token = localStorage.getItem("nvchat_authToken") || ""; } catch (e) {}
    }
    try { history.replaceState(null, "", isCode ? "#code" : "#chat"); } catch (e) {}
  }

  chatBtn.addEventListener("click", () => setView("chat"));
  codeBtn.addEventListener("click", () => setView("code"));

  const codeEntryBtn = document.getElementById("codeEntryBtn");
  if (codeEntryBtn) codeEntryBtn.addEventListener("click", (e) => { e.preventDefault(); setView("code"); });
  const backToChat = document.getElementById("backToChat");
  if (backToChat) backToChat.addEventListener("click", (e) => { e.preventDefault(); setView("chat"); });

  if (switchEl) {
    let startX = null;
    switchEl.addEventListener("pointerdown", (e) => { startX = e.clientX; });
    switchEl.addEventListener("pointerup", (e) => {
      if (startX == null) return;
      const dx = e.clientX - startX;
      startX = null;
      if (dx < -24) setView("code");
      else if (dx > 24) setView("chat");
    });
    switchEl.addEventListener("pointercancel", () => { startX = null; });
  }

  setView(location.hash === "#code" ? "code" : "chat");
  window.__setAppView = setView;
})();
