"use strict";
/* ---------- Bảng Trình duyệt: xem trực tiếp trang của Agent + bàn giao quyền ---------- */
let currentBrowserPageId = null;
let browserShotTimer = null;
let browserUserClosedPanel = false;
let browserShotUnsupported = false;

async function browserApi(pathname, { method = "GET", body = undefined } = {}) {
  const res = await fetch(pathname, {
    method,
    headers: {
      Authorization: "Bearer " + token,
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401) { expireAuth(); return null; }
  return res.json().catch(() => null);
}

function browserPanelOpen() {
  return !!browserPanel && browserPanel.style.display !== "none";
}

function renderBrowserStatus(page) {
  if (!browserStatus) return;
  if (!page) {
    browserStatus.textContent = "Chưa có trang nào đang mở";
    if (browserTakeBtn) browserTakeBtn.style.display = "none";
    if (browserReleaseBtn) browserReleaseBtn.style.display = "none";
    return;
  }
  const mine = page.controller === "user";
  browserStatus.textContent = mine
    ? "Bạn đang điều khiển trang này — Agent đã dừng thao tác ở đây"
    : "Agent đang điều khiển";
  if (browserTakeBtn) browserTakeBtn.style.display = mine ? "none" : "";
  if (browserReleaseBtn) browserReleaseBtn.style.display = mine ? "" : "none";
  if (browserMeta) browserMeta.textContent = `${page.title || ""} ${page.url || ""} [${page.engine || page.kind}]`.trim();
}

async function refreshBrowserPages(autoOpen) {
  const data = await browserApi("/api/coding/browser/pages");
  const pages = Array.isArray(data?.pages) ? data.pages : [];
  if (!pages.length) {
    browserUserClosedPanel = false;
    if (!currentBrowserPageId) renderBrowserStatus(null);
    return pages;
  }
  if (!pages.some((p) => p.pageId === currentBrowserPageId)) currentBrowserPageId = pages[0].pageId;
  const current = pages.find((p) => p.pageId === currentBrowserPageId) || pages[0];
  renderBrowserStatus(current);
  if (autoOpen && !browserPanelOpen() && !browserUserClosedPanel) openBrowserPanel();
  return pages;
}

async function pollBrowserShot() {
  if (!browserPanelOpen() || !currentBrowserPageId || browserShotUnsupported) return;
  const data = await browserApi("/api/coding/browser/screenshot?pageId=" + encodeURIComponent(currentBrowserPageId));
  if (!data) return;
  if (data.unsupported) {
    browserShotUnsupported = true;
    if (browserShot) browserShot.style.display = "none";
    if (browserUnsupported) browserUnsupported.style.display = "";
    return;
  }
  if (browserShot && data.image) {
    browserShot.src = data.image;
    browserShot.style.display = "";
  }
  if (browserUnsupported) browserUnsupported.style.display = "none";
  renderBrowserStatus({
    pageId: currentBrowserPageId, engine: data.engine, kind: "cdp",
    url: data.url || "", title: data.title || "", controller: data.controller || "agent",
  });
}

function openBrowserPanel() {
  if (!browserPanel) return;
  browserPanel.style.display = "";
  browserShotUnsupported = false;
  refreshBrowserPages(false).then(() => pollBrowserShot());
  if (browserShotTimer) clearInterval(browserShotTimer);
  browserShotTimer = setInterval(() => { pollBrowserShot(); }, 900);
}

function closeBrowserPanel(manual) {
  if (browserPanel) browserPanel.style.display = "none";
  if (browserShotTimer) { clearInterval(browserShotTimer); browserShotTimer = null; }
  if (manual) browserUserClosedPanel = true;
}

async function setBrowserControl(action) {
  if (!currentBrowserPageId) return null;
  const data = await browserApi("/api/coding/browser/control", {
    method: "POST", body: { pageId: currentBrowserPageId, action },
  });
  await refreshBrowserPages(false);
  return data;
}

async function sendBrowserInput(payload) {
  if (!currentBrowserPageId) return;
  const data = await browserApi("/api/coding/browser/input", {
    method: "POST", body: { pageId: currentBrowserPageId, ...payload },
  });
  if (data?.snapshot && browserSnapshotText) {
    browserSnapshotText.textContent = data.snapshot;
    browserSnapshotText.style.display = "";
  }
  if (data?.error && browserStatus) browserStatus.textContent = data.error;
  await refreshBrowserPages(false);
  pollBrowserShot();
}

async function ensureUserControl() {
  const pages = await refreshBrowserPages(false);
  const page = (pages || []).find((p) => p.pageId === currentBrowserPageId);
  if (page && page.controller !== "user") await setBrowserControl("take");
}

const openBrowserPanelBtn = codeEl("openBrowserPanelBtn");
if (openBrowserPanelBtn) openBrowserPanelBtn.addEventListener("click", () => {
  browserUserClosedPanel = false;
  openBrowserPanel();
});
const browserClosePanelBtn = codeEl("browserClosePanelBtn");
if (browserClosePanelBtn) browserClosePanelBtn.addEventListener("click", () => closeBrowserPanel(true));
const browserRefreshBtn = codeEl("browserRefreshBtn");
if (browserRefreshBtn) browserRefreshBtn.addEventListener("click", async () => {
  browserShotUnsupported = false;
  await refreshBrowserPages(false);
  await sendBrowserInput({ kind: "refresh" });
});
if (browserTakeBtn) browserTakeBtn.addEventListener("click", async () => {
  await setBrowserControl("take");
  pollBrowserShot();
});
if (browserReleaseBtn) browserReleaseBtn.addEventListener("click", async () => {
  await setBrowserControl("release");
  pollBrowserShot();
});
if (browserShot) browserShot.addEventListener("click", async (e) => {
  const rect = browserShot.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  await ensureUserControl();
  await sendBrowserInput({
    kind: "click",
    x: Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)),
    y: Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height)),
  });
});
async function sendBrowserTypedText() {
  const text = browserTypeInput ? browserTypeInput.value : "";
  if (!text) return;
  await ensureUserControl();
  await sendBrowserInput({ kind: "type", text });
  if (browserTypeInput) browserTypeInput.value = "";
}
const browserTypeSendBtn = codeEl("browserTypeSendBtn");
if (browserTypeSendBtn) browserTypeSendBtn.addEventListener("click", sendBrowserTypedText);
if (browserTypeInput) browserTypeInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") { e.preventDefault(); sendBrowserTypedText(); }
});
const browserEnterBtn = codeEl("browserEnterBtn");
if (browserEnterBtn) browserEnterBtn.addEventListener("click", async () => {
  await ensureUserControl();
  await sendBrowserInput({ kind: "key", key: "Enter" });
});
const browserScrollBtn = codeEl("browserScrollBtn");
if (browserScrollBtn) browserScrollBtn.addEventListener("click", async () => {
  await ensureUserControl();
  await sendBrowserInput({ kind: "scroll", deltaY: 400 });
});

/* Tự mở bảng khi Agent mở trang đầu tiên; đóng trang thì reset mốc tự mở. */
setInterval(() => { refreshBrowserPages(true).catch(() => {}); }, 3000);
