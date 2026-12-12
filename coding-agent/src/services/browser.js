"use strict";
/* ===== Trình duyệt headless qua CDP tự viết (không dùng thư viện trình duyệt) =====
   Khởi chạy Chromium headless khi máy chủ có sẵn (BROWSER_EXECUTABLE hoặc các
   tên phổ biến trong PATH), giao tiếp bằng giao thức DevTools qua WebSocket.
   Chặn điều hướng tới địa chỉ nội bộ/metadata. Chưa có trình duyệt thì mọi
   công cụ báo rõ "chưa có trình duyệt" thay vì lỗi mơ hồ. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import { isPrivateHost } from "./search.js";
import * as tools from "../agent/tools.js";

const BROWSER_TOOLS = [
  {
    type: "function",
    function: {
      name: "browser_open",
      description: "Mở một trang web bằng trình duyệt headless và trả về bản chụp cấu trúc trang (tiêu đề, liên kết, nút, ô nhập kèm mã tham chiếu e0, e1...). Dùng mã tham chiếu để click/gõ ở browser_act.",
      parameters: { type: "object", properties: { url: { type: "string", description: "URL http/https cần mở" } }, required: ["url"] },
    },
  },
  {
    type: "function",
    function: {
      name: "browser_snapshot",
      description: "Chụp lại cấu trúc hiện tại của một trang đã mở (sau khi click/điều hướng).",
      parameters: { type: "object", properties: { pageId: { type: "string", description: "Id trang nhận được từ browser_open" } }, required: ["pageId"] },
    },
  },
  {
    type: "function",
    function: {
      name: "browser_act",
      description: "Thao tác trên trang đã mở: click hoặc gõ chữ vào phần tử theo mã tham chiếu (ref) từ bản chụp gần nhất; hoặc navigate tới URL mới.",
      parameters: {
        type: "object",
        properties: {
          pageId: { type: "string" },
          action: { type: "string", enum: ["click", "type", "navigate"], description: "Hành động cần làm" },
          ref: { type: "string", description: "Mã tham chiếu phần tử, ví dụ e3 (bắt buộc với click/type)" },
          value: { type: "string", description: "Nội dung gõ vào với action=type; URL đích với action=navigate" },
        },
        required: ["pageId", "action"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "browser_screenshot",
      description: "Chụp ảnh màn hình trang đã mở, lưu PNG vào thư mục screenshots/ trong workspace và trả về đường dẫn. Sau đó dùng read để xem ảnh nếu model đọc được ảnh.",
      parameters: { type: "object", properties: { pageId: { type: "string" } }, required: ["pageId"] },
    },
  },
  {
    type: "function",
    function: {
      name: "browser_close",
      description: "Đóng một trang đã mở (hoặc toàn bộ trình duyệt nếu không truyền pageId).",
      parameters: { type: "object", properties: { pageId: { type: "string" } } },
    },
  },
];

const NO_BROWSER_TEXT = "Chưa có trình duyệt trên máy chủ này (chưa cài Chromium). Công cụ browser cần Chromium headless hoặc biến môi trường BROWSER_EXECUTABLE trỏ tới trình duyệt — hãy báo rõ điều này cho người dùng thay vì đoán nội dung trang.";

function findBrowserExecutable() {
  const fromEnv = String(process.env.BROWSER_EXECUTABLE || "").trim();
  if (fromEnv && fs.existsSync(fromEnv)) return fromEnv;
  const candidates = ["chromium", "chromium-browser", "google-chrome", "google-chrome-stable", "chrome"];
  const dirs = String(process.env.PATH || "").split(path.delimiter).filter(Boolean);
  for (const dir of dirs) {
    for (const name of candidates) {
      const full = path.join(dir, name);
      try { if (fs.statSync(full).isFile()) return full; } catch {}
    }
  }
  return null;
}

function assertPublicUrl(urlStr) {
  let u;
  try { u = new URL(String(urlStr || "")); } catch { throw new Error("URL không hợp lệ"); }
  if (!["http:", "https:"].includes(u.protocol)) throw new Error("Chỉ hỗ trợ http/https");
  if (isPrivateHost(u.hostname)) throw new Error("Địa chỉ nội bộ/metadata không được truy cập bằng trình duyệt");
  return u.href;
}

/* JS chạy trong trang: gom cấu trúc truy cập được + css path cho từng phần tử có ref. */
const SNAPSHOT_JS = `(() => {
  const cssPath = (el) => {
    const parts = [];
    let node = el;
    while (node && node.nodeType === 1 && node !== document.body) {
      let part = node.tagName.toLowerCase();
      if (node.id) { part += '#' + CSS.escape(node.id); parts.unshift(part); break; }
      const parent = node.parentElement;
      if (parent) {
        const sibs = [...parent.children].filter((c) => c.tagName === node.tagName);
        if (sibs.length > 1) part += ':nth-of-type(' + (sibs.indexOf(node) + 1) + ')';
      }
      parts.unshift(part);
      node = parent;
    }
    return parts.join(' > ');
  };
  const refs = [];
  const lines = [];
  const push = (el, label) => {
    const ref = 'e' + refs.length;
    refs.push({ ref, path: cssPath(el), tag: el.tagName.toLowerCase(), label: label.slice(0, 80) });
    lines.push('[' + ref + '] ' + label);
  };
  const h = document.querySelector('h1,h2,h3');
  lines.push('Title: ' + (document.title || ''));
  if (h) lines.push('Heading: ' + (h.innerText || '').trim().slice(0, 120));
  document.querySelectorAll('a[href],button,input,textarea,select').forEach((el) => {
    if (refs.length >= 120) return;
    const tag = el.tagName.toLowerCase();
    let label = '';
    if (tag === 'a') label = 'link: ' + (el.innerText || el.href || '').trim().slice(0, 60) + ' -> ' + el.href;
    else if (tag === 'button') label = 'button: ' + (el.innerText || '').trim().slice(0, 60);
    else if (tag === 'input') label = 'input[' + (el.type || 'text') + ']: ' + (el.placeholder || el.name || el.getAttribute('aria-label') || '');
    else if (tag === 'textarea') label = 'textarea: ' + (el.placeholder || el.name || '');
    else if (tag === 'select') label = 'select: ' + (el.name || '');
    if (label) push(el, label);
  });
  const bodyText = (document.body?.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 3000);
  return { title: document.title || '', url: location.href, refs, lines, bodyText };
})()`;

class CdpBrowser {
  constructor() {
    this.proc = null;
    this.ws = null;
    this.nextId = 1;
    this.pending = new Map();
    this.pages = new Map(); // pageId -> {targetId, sessionId, refs, consoleLogs}
    this.launching = null;
  }

  async ensureLaunched() {
    if (this.ws && this.proc && !this.proc.killed) return true;
    if (this.launching) return this.launching;
    this.launching = this.launch().finally(() => { this.launching = null; });
    return this.launching;
  }

  launch() {
    return new Promise((resolve) => {
      const exe = findBrowserExecutable();
      if (!exe) return resolve(false);
      const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "coding-browser-"));
      const proc = spawn(exe, [
        "--headless=new", "--disable-gpu", "--no-sandbox", "--disable-dev-shm-usage",
        "--remote-debugging-port=0", `--user-data-dir=${userDataDir}`,
      ], { stdio: ["ignore", "pipe", "pipe"] });
      let settled = false;
      const fail = () => { if (!settled) { settled = true; try { proc.kill("SIGKILL"); } catch {} resolve(false); } };
      const timer = setTimeout(fail, 20000);
      let stderrBuf = "";
      proc.stderr.on("data", (d) => {
        stderrBuf += d;
        const m = stderrBuf.match(/DevTools listening on (ws:\/\/\S+)/);
        if (m && !settled) {
          settled = true;
          clearTimeout(timer);
          this.connectWs(m[1], proc).then((ok) => resolve(ok)).catch(() => resolve(false));
        }
      });
      proc.on("error", fail);
      proc.on("exit", () => {
        if (this.proc === proc) { this.proc = null; this.ws = null; this.pages.clear(); }
        if (!settled) fail();
      });
      this.proc = proc;
    });
  }

  connectWs(wsUrl, proc) {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(wsUrl);
      const timer = setTimeout(() => { try { ws.close(); } catch {} reject(new Error("Kết nối DevTools quá thời gian")); }, 15000);
      ws.addEventListener("open", () => {
        clearTimeout(timer);
        this.ws = ws;
        this.proc = proc;
        ws.addEventListener("message", (ev) => this.onMessage(String(ev.data || "")));
        ws.addEventListener("close", () => {
          if (this.ws === ws) { this.ws = null; this.pages.clear(); }
          for (const p of this.pending.values()) p.reject(new Error("Kết nối DevTools đã đóng"));
          this.pending.clear();
        });
        resolve(true);
      });
      ws.addEventListener("error", (e) => { clearTimeout(timer); reject(e); });
    });
  }

  onMessage(text) {
    let msg;
    try { msg = JSON.parse(text); } catch { return; }
    if (msg.id && this.pending.has(msg.id)) {
      const p = this.pending.get(msg.id);
      this.pending.delete(msg.id);
      if (msg.error) p.reject(new Error(msg.error.message || "Lỗi CDP"));
      else p.resolve(msg.result || {});
      return;
    }
    if (msg.method === "Page.loadEventFired" && msg.sessionId) {
      const page = [...this.pages.values()].find((pg) => pg.sessionId === msg.sessionId);
      if (page?._loadResolve) { const r = page._loadResolve; page._loadResolve = null; r(); }
    }
    if (msg.method === "Runtime.consoleAPICalled" && msg.sessionId) {
      const page = [...this.pages.values()].find((pg) => pg.sessionId === msg.sessionId);
      if (page) {
        const txt = (msg.params?.args || []).map((a) => String(a.value ?? a.description ?? "")).join(" ").slice(0, 300);
        if (txt) page.consoleLogs.push(txt);
        if (page.consoleLogs.length > 50) page.consoleLogs.splice(0, page.consoleLogs.length - 50);
      }
    }
  }

  send(method, params = {}, sessionId = undefined) {
    return new Promise((resolve, reject) => {
      if (!this.ws || this.ws.readyState !== 1) return reject(new Error("Trình duyệt chưa kết nối"));
      const id = this.nextId++;
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
      setTimeout(() => {
        if (this.pending.delete(id)) reject(new Error(`CDP quá thời gian: ${method}`));
      }, 30000).unref?.();
    });
  }

  async evaluate(page, expression) {
    const r = await this.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }, page.sessionId);
    if (r.exceptionDetails) {
      const desc = r.exceptionDetails.exception?.description || r.exceptionDetails.text || "lỗi evaluate";
      throw new Error(String(desc).slice(0, 400));
    }
    return r.result?.value;
  }

  async waitLoad(page, timeoutMs = 20000) {
    await new Promise((resolve) => {
      const timer = setTimeout(resolve, timeoutMs);
      page._loadResolve = () => { clearTimeout(timer); resolve(); };
    });
  }

  async openPage(urlStr) {
    const url = assertPublicUrl(urlStr);
    const ok = await this.ensureLaunched();
    if (!ok) return null;
    const { targetId } = await this.send("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await this.send("Target.attachToTarget", { targetId, flatten: true });
    const pageId = "page_" + crypto.randomUUID().slice(0, 8);
    const page = { pageId, targetId, sessionId, refs: [], consoleLogs: [], _loadResolve: null };
    this.pages.set(pageId, page);
    await this.send("Page.enable", {}, sessionId).catch(() => {});
    await this.send("Runtime.enable", {}, sessionId).catch(() => {});
    await this.send("Page.navigate", { url }, sessionId);
    await this.waitLoad(page);
    return page;
  }

  async snapshot(page) {
    const data = await this.evaluate(page, SNAPSHOT_JS);
    page.refs = (data?.refs || []).map((r) => ({ ref: r.ref, cssPath: r.path, tag: r.tag, label: r.label }));
    const head = [`Trang: ${data?.title || ""} (${data?.url || ""}) [pageId: ${page.pageId}]`];
    if (data?.lines?.length) head.push(...data.lines.slice(1));
    if (data?.bodyText) head.push("", "Nội dung chính:", String(data.bodyText).slice(0, 2500));
    if (page.consoleLogs.length) head.push("", "Console gần đây:", page.consoleLogs.slice(-5).join("\n"));
    return head.join("\n").slice(0, 12000);
  }

  getPage(pageId) {
    const page = this.pages.get(String(pageId || ""));
    if (!page) throw new Error(`Không tìm thấy trang đã mở: ${pageId}`);
    return page;
  }

  closeAll() {
    for (const page of this.pages.values()) {
      this.send("Target.closeTarget", { targetId: page.targetId }).catch(() => {});
    }
    this.pages.clear();
    try { this.ws?.close(); } catch {}
    try { this.proc?.kill("SIGTERM"); } catch {}
    this.ws = null;
    this.proc = null;
  }
}

const browser = new CdpBrowser();

async function browserOpen(url) {
  const page = await browser.openPage(url);
  if (!page) return NO_BROWSER_TEXT;
  return await browser.snapshot(page);
}
async function browserSnapshot(pageId) {
  const page = browser.getPage(pageId);
  return await browser.snapshot(page);
}
async function browserAct(args) {
  const page = browser.getPage(args?.pageId);
  const action = String(args?.action || "");
  if (action === "navigate") {
    const url = assertPublicUrl(args?.value || "");
    await browser.send("Page.navigate", { url }, page.sessionId);
    await browser.waitLoad(page);
    return await browser.snapshot(page);
  }
  if (action !== "click" && action !== "type") throw new Error(`Hành động không hợp lệ: ${action}`);
  const ref = browser.getPage(args.pageId).refs.find((r) => r.ref === String(args?.ref || ""));
  if (!ref) throw new Error(`Không tìm thấy phần tử ${args?.ref} trong bản chụp gần nhất — hãy chụp lại trang bằng browser_snapshot`);
  const pathJson = JSON.stringify(ref.cssPath);
  if (action === "click") {
    await browser.evaluate(page, `(() => { const el = document.querySelector(${pathJson}); if (!el) return 'not-found'; el.scrollIntoView(); el.click(); return 'clicked'; })()`);
  } else {
    const valJson = JSON.stringify(String(args?.value || ""));
    await browser.evaluate(page, `(() => {
      const el = document.querySelector(${pathJson});
      if (!el) return 'not-found';
      el.focus();
      const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')?.set;
      if (setter) setter.call(el, ${valJson}); else el.value = ${valJson};
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return 'typed';
    })()`);
  }
  await new Promise((r) => setTimeout(r, 800));
  return await browser.snapshot(page);
}
async function browserScreenshot(args, workspaceRoot) {
  const page = browser.getPage(args?.pageId);
  const r = await browser.send("Page.captureScreenshot", { format: "png" }, page.sessionId);
  if (!r.data) throw new Error("Chụp màn hình thất bại");
  const { abs: dirAbs } = tools.resolveInWorkspace(workspaceRoot, "screenshots");
  fs.mkdirSync(dirAbs, { recursive: true });
  const fileName = `browser-${new Date().toISOString().replace(/[:.]/g, "-")}.png`;
  const abs = path.join(dirAbs, fileName);
  fs.writeFileSync(abs, Buffer.from(r.data, "base64"));
  return `Đã lưu ảnh chụp màn hình tại screenshots/${fileName}. Dùng read với path="screenshots/${fileName}" để xem nếu bạn đọc được ảnh.`;
}
async function browserClose(args) {
  if (!args?.pageId) {
    browser.closeAll();
    return "Đã đóng toàn bộ trình duyệt headless.";
  }
  const pageId = String(args.pageId);
  const page = browser.getPage(pageId);
  await browser.send("Target.closeTarget", { targetId: page.targetId }).catch(() => {});
  browser.pages.delete(pageId);
  return `Đã đóng trang ${pageId}.`;
}
function browserAvailable() {
  return !!findBrowserExecutable();
}

export {
  BROWSER_TOOLS, NO_BROWSER_TEXT, findBrowserExecutable, browserAvailable,
  browserOpen, browserSnapshot, browserAct, browserScreenshot, browserClose, assertPublicUrl,
};
