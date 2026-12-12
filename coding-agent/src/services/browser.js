"use strict";
/* ===== Trình duyệt headless đa nhân (CDP tự viết + adapter CLI h5i) =====
   Bốn nhân, thứ tự ưu tiên khi auto: chrome → lightpanda → obscura → h5i.
   chrome/lightpanda/obscura đều nói CDP qua WebSocket (dùng chung lớp
   CdpBrowser); h5i điều khiển bằng CLI theo phiên (adapter riêng).
   Chặn điều hướng tới địa chỉ nội bộ/metadata. Chưa có nhân nào thì mọi
   công cụ báo rõ thay vì lỗi mơ hồ. */
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { execFile, spawn } from "node:child_process";
import { isPrivateHost } from "./search.js";
import * as tools from "../agent/tools.js";

const ENGINE_ORDER = ["chrome", "lightpanda", "obscura", "h5i"];
const ENGINE_INFO = {
  chrome: {
    label: "chrome (Google Chrome/Chromium qua CDP)",
    envName: "BROWSER_EXECUTABLE",
    hint: "cài Chromium/Google Chrome (chromium, chromium-browser, google-chrome...) vào PATH, hoặc đặt BROWSER_EXECUTABLE=/đường/dẫn/tới/chrome",
  },
  lightpanda: {
    label: "lightpanda (CDP server)",
    envName: "LIGHTPANDA_BIN",
    hint: "cài binary lightpanda (https://lightpanda.io) vào PATH, hoặc đặt LIGHTPANDA_BIN=/đường/dẫn/tới/lightpanda",
  },
  obscura: {
    label: "obscura (CDP server)",
    envName: "OBSCURA_BIN",
    hint: "cài binary obscura vào PATH, hoặc đặt OBSCURA_BIN=/đường/dẫn/tới/obscura",
  },
  h5i: {
    label: "h5i (CLI theo phiên)",
    envName: "H5I_BIN",
    hint: "cài h5i (lệnh `h5i browser ...`) hoặc h5i-browser (https://github.com/nocompiler-dev/h5i-browser) vào PATH, hoặc đặt H5I_BIN=/đường/dẫn/tới/h5i",
  },
};

const BROWSER_TOOLS = [
  {
    type: "function",
    function: {
      name: "browser_open",
      description: "Mở một trang web bằng trình duyệt headless và trả về bản chụp cấu trúc trang (tiêu đề, liên kết, nút, ô nhập kèm mã tham chiếu e0, e1...). Dùng mã tham chiếu để click/gõ ở browser_act. Hãy tự chọn nhân trình duyệt (engine) phù hợp với công việc ngay khi mở: chỉ đọc tài liệu, bấm liên kết hay điền form cơ bản thì chọn h5i (nhẹ nhất); trang thường cần chạy JavaScript thì chọn lightpanda hoặc obscura; cần độ tương thích cao nhất thì chọn chrome. Chỉ truyền engine khi đã cân nhắc; bỏ qua hoặc để \"auto\" thì hệ thống tự dùng nhân đầu tiên có sẵn theo thứ tự chrome → lightpanda → obscura → h5i.",
      parameters: {
        type: "object",
        properties: {
          url: { type: "string", description: "URL http/https cần mở" },
          engine: { type: "string", enum: ["auto", "chrome", "lightpanda", "obscura", "h5i"], description: "Nhân trình duyệt: hãy tự chọn theo công việc — \"h5i\" cho việc cơ bản (đọc trang, bấm liên kết, điền form đơn giản), \"lightpanda\"/\"obscura\" cho trang cần JavaScript, \"chrome\" cho độ tương thích cao nhất. Bỏ qua hoặc \"auto\" = hệ thống tự chọn nhân đầu tiên có sẵn. Chọn nhân chưa cài sẽ báo lỗi rõ ràng chứ không tự chuyển sang nhân khác." },
        },
        required: ["url"],
      },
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

const NO_BROWSER_TEXT = "Chưa có nhân trình duyệt nào trên máy chủ này (đã kiểm tra chrome, lightpanda, obscura, h5i). Công cụ browser cần một trong bốn nhân này — ví dụ Chromium headless, hoặc đặt biến môi trường BROWSER_EXECUTABLE / LIGHTPANDA_BIN / OBSCURA_BIN / H5I_BIN trỏ tới binary — hãy báo rõ điều này cho người dùng thay vì đoán nội dung trang.";

const CHROME_CANDIDATES = ["chromium", "chromium-browser", "google-chrome", "google-chrome-stable", "chrome"];

function isFile(p) {
  try { return !!p && fs.statSync(p).isFile(); } catch { return false; }
}

function findInPath(env, names) {
  const dirs = String(env?.PATH || "").split(path.delimiter).filter(Boolean);
  for (const dir of dirs) {
    for (const name of names) {
      const full = path.join(dir, name);
      if (isFile(full)) return full;
    }
  }
  return null;
}

function findBrowserExecutable(env = process.env) {
  const fromEnv = String(env.BROWSER_EXECUTABLE || "").trim();
  if (fromEnv && isFile(fromEnv)) return fromEnv;
  return findInPath(env, CHROME_CANDIDATES);
}

/* Giải một binary nhân: env ghi đè thắng PATH; env đặt mà file không tồn tại
   thì coi như chưa cài (kèm ghi chú trong hint qua trường envMissing). */
function resolveEngineBin(env, engineId, pathNames) {
  const info = ENGINE_INFO[engineId];
  const fromEnv = String(env[info.envName] || "").trim();
  if (fromEnv) {
    if (isFile(fromEnv)) return { bin: fromEnv, fromEnv: true, envValue: fromEnv };
    return { bin: null, fromEnv: true, envValue: fromEnv, envMissing: true };
  }
  const found = findInPath(env, pathNames);
  return { bin: found, fromEnv: false };
}

let detectCache = null; // {signature, engines}
function detectEngines(env = process.env) {
  const signature = [env.PATH, env.BROWSER_EXECUTABLE, env.LIGHTPANDA_BIN, env.OBSCURA_BIN, env.H5I_BIN].join("\0");
  if (env === process.env && detectCache && detectCache.signature === signature) return detectCache.engines;
  const chromeBin = findBrowserExecutable(env);
  const chromeEnv = String(env.BROWSER_EXECUTABLE || "").trim();
  const defs = [
    { id: "chrome", available: !!chromeBin, bin: chromeBin, envMissing: !!chromeEnv && !isFile(chromeEnv), envValue: chromeEnv },
    { id: "lightpanda", ...resolveEngineBin(env, "lightpanda", ["lightpanda"]) },
    { id: "obscura", ...resolveEngineBin(env, "obscura", ["obscura"]) },
    { id: "h5i", ...resolveEngineBin(env, "h5i", ["h5i", "h5i-browser"]) },
  ];
  const engines = defs.map((d) => {
    const info = ENGINE_INFO[d.id];
    let hint = info.hint;
    if (d.envMissing) hint += ` (đã đặt ${info.envName}=${d.envValue} nhưng đường dẫn không tồn tại/không phải file)`;
    return { id: d.id, label: info.label, available: !!d.available || !!d.bin, bin: d.bin || null, hint };
  });
  if (env === process.env) detectCache = { signature, engines };
  return engines;
}

/* Hàm thuần: chọn nhân theo yêu cầu + danh sách nhân đang có.
   "auto" → ưu tiên chrome → lightpanda → obscura → h5i; không có nhân nào → null.
   Chọn tay nhân chưa có → null (browserOpen tự soạn thông báo, không rơi xuống nhân khác).
   Tên nhân không hợp lệ → ném lỗi liệt kê giá trị hợp lệ. */
function chooseEngine(requested, availableIds) {
  const req = String(requested ?? "auto").trim().toLowerCase() || "auto";
  if (req !== "auto" && !ENGINE_ORDER.includes(req)) {
    throw new Error(`Nhân trình duyệt không hợp lệ: "${requested}". Giá trị hợp lệ: auto, chrome, lightpanda, obscura, h5i.`);
  }
  const avail = Array.isArray(availableIds) ? availableIds : [];
  if (req === "auto") return ENGINE_ORDER.find((id) => avail.includes(id)) || null;
  return avail.includes(req) ? req : null;
}

function engineListText(detected) {
  return detected.map((d) => `- ${d.id}: ${d.available ? `đã cài (${d.bin || "trong PATH"})` : `chưa cài — ${d.hint}`}`).join("\n");
}

function noEngineMessage(requested, detected) {
  const req = String(requested ?? "auto").trim().toLowerCase() || "auto";
  const avail = detected.filter((d) => d.available);
  const lines = [];
  if (req !== "auto") {
    lines.push(`Nhân trình duyệt "${req}" chưa được cài trên máy chủ này nên không thể dùng theo yêu cầu chọn tay (hệ thống không tự chuyển sang nhân khác).`);
  } else {
    lines.push("Chưa có nhân trình duyệt nào trên máy chủ này (đã kiểm tra cả 4 nhân: chrome, lightpanda, obscura, h5i).");
  }
  lines.push(avail.length ? `Các nhân đang có: ${avail.map((d) => d.id).join(", ")}.` : "Hiện không có nhân nào khả dụng.");
  lines.push("", "Trạng thái từng nhân:" + "\n" + engineListText(detected));
  lines.push("", "Hãy báo rõ điều này cho người dùng thay vì đoán nội dung trang.");
  return lines.join("\n");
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

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.once("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const port = srv.address()?.port;
      srv.close(() => resolve(port));
    });
  });
}

class CdpBrowser {
  constructor(engineId) {
    this.engineId = engineId;
    this.proc = null;
    this.ws = null;
    this.nextId = 1;
    this.pending = new Map();
    this.pages = new Map(); // pageId -> {pageId, engine, targetId, sessionId, refs, consoleLogs}
    this.launching = null;
    this.launchError = "";
  }

  async ensureLaunched() {
    if (this.ws && this.proc && !this.proc.killed) return true;
    if (this.launching) return this.launching;
    this.launching = this.launch().finally(() => { this.launching = null; });
    return this.launching;
  }

  launch() {
    return this.engineId === "chrome" ? this.launchChrome() : this.launchCdpServer();
  }

  /* chrome: cơ chế gốc — port=0, đọc ws URL từ stderr. */
  launchChrome() {
    return new Promise((resolve) => {
      const exe = findBrowserExecutable();
      if (!exe) { this.launchError = "không tìm thấy Chromium trong PATH (hoặc BROWSER_EXECUTABLE trỏ tới file không tồn tại)"; return resolve(false); }
      const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "coding-browser-"));
      const proc = spawn(exe, [
        "--headless=new", "--disable-gpu", "--no-sandbox", "--disable-dev-shm-usage",
        "--remote-debugging-port=0", `--user-data-dir=${userDataDir}`,
      ], { stdio: ["ignore", "pipe", "pipe"] });
      let settled = false;
      const fail = (why) => {
        if (!settled) {
          settled = true;
          this.launchError = why || "trình duyệt thoát trước khi sẵn sàng";
          try { proc.kill("SIGKILL"); } catch {}
          resolve(false);
        }
      };
      const timer = setTimeout(() => fail("trình duyệt quá thời gian khởi động (20s)"), 20000);
      let stderrBuf = "";
      proc.stderr.on("data", (d) => {
        stderrBuf += d;
        const m = stderrBuf.match(/DevTools listening on (ws:\/\/\S+)/);
        if (m && !settled) {
          settled = true;
          clearTimeout(timer);
          this.connectWs(m[1], proc).then((ok) => resolve(ok)).catch((e) => { this.launchError = `kết nối DevTools thất bại: ${e?.message || e}`; resolve(false); });
        }
      });
      proc.on("error", (e) => fail(`spawn ${exe} thất bại: ${e?.message || e}`));
      proc.on("exit", () => {
        if (this.proc === proc) { this.proc = null; this.ws = null; this.pages.clear(); }
        if (!settled) fail("trình duyệt thoát trước khi sẵn sàng");
      });
      this.proc = proc;
    });
  }

  /* lightpanda/obscura: CDP server trên port trống, dò endpoint theo thứ tự
     /json/version → /devtools/browser → gốc. */
  async launchCdpServer() {
    const det = detectEngines().find((d) => d.id === this.engineId);
    const bin = det?.bin;
    if (!bin) { this.launchError = `${this.engineId} chưa cài`; return false; }
    let port;
    try { port = await getFreePort(); } catch (e) { this.launchError = `không lấy được port trống: ${e?.message || e}`; return false; }
    if (!port) { this.launchError = "không lấy được port trống"; return false; }
    const args = this.engineId === "lightpanda"
      ? ["serve", "--host", "127.0.0.1", "--port", String(port)]
      : ["serve", "--port", String(port)]; // obscura: KHÔNG truyền --allow-private-network (assertPublicUrl đã chặn host nội bộ)
    const proc = spawn(bin, args, { stdio: ["ignore", "pipe", "pipe"] });
    this.proc = proc;
    const state = { dead: false, error: "", tail: "" };
    const keepTail = (d) => { state.tail = (state.tail + String(d)).slice(-1000); };
    proc.stdout?.on("data", keepTail);
    proc.stderr?.on("data", keepTail);
    proc.on("error", (e) => { state.dead = true; state.error = `spawn ${bin} ${args.join(" ")} thất bại: ${e?.message || e}`; });
    proc.on("exit", () => {
      state.dead = true;
      if (this.proc === proc) { this.ws = null; this.pages.clear(); }
    });
    const ok = await this.connectCdpServer(port, proc, state).catch(() => false);
    if (!ok) {
      this.launchError = state.error || (state.tail.trim() ? `tiến trình báo: ${state.tail.trim().slice(-300)}` : "không kết nối được CDP server trong 20s");
      try { proc.kill("SIGKILL"); } catch {}
      if (this.proc === proc) this.proc = null;
      return false;
    }
    return true;
  }

  async connectCdpServer(port, proc, state) {
    const deadline = Date.now() + 20000;
    const candidates = [
      `ws://127.0.0.1:${port}/devtools/browser`,
      `ws://127.0.0.1:${port}/`,
    ];
    let ci = 0;
    while (Date.now() < deadline) {
      if (state.dead || proc.exitCode !== null) return false;
      let wsUrl = null;
      try {
        const r = await fetch(`http://127.0.0.1:${port}/json/version`, { signal: AbortSignal.timeout(1500) });
        if (r.ok) {
          const j = await r.json().catch(() => null);
          wsUrl = j?.webSocketDebuggerUrl || null;
        }
      } catch {}
      if (wsUrl) {
        try { return await this.connectWs(wsUrl, proc, 4000); } catch { /* thử tiếp các đường còn lại */ }
      }
      if (ci < candidates.length) {
        const cand = candidates[ci++];
        try { return await this.connectWs(cand, proc, 3000); } catch { /* vòng lặp sau thử /json/version tiếp */ }
      }
      await sleep(300);
    }
    return false;
  }

  connectWs(wsUrl, proc, timeoutMs = 15000) {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(wsUrl);
      const timer = setTimeout(() => { try { ws.close(); } catch {} reject(new Error("Kết nối DevTools quá thời gian")); }, timeoutMs);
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
      ws.addEventListener("error", (e) => { clearTimeout(timer); try { ws.close(); } catch {} reject(e instanceof Error ? e : new Error("Kết nối DevTools lỗi")); });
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

  loadTimeoutMs() {
    return this.engineId === "chrome" ? 20000 : 8000;
  }

  async openPage(urlStr) {
    const url = assertPublicUrl(urlStr);
    const ok = await this.ensureLaunched();
    if (!ok) return null;
    const { targetId } = await this.send("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await this.send("Target.attachToTarget", { targetId, flatten: true });
    const pageId = "page_" + crypto.randomUUID().slice(0, 8);
    const page = { pageId, engine: this.engineId, targetId, sessionId, refs: [], consoleLogs: [], _loadResolve: null };
    this.pages.set(pageId, page);
    await this.send("Page.enable", {}, sessionId).catch(() => {});
    await this.send("Runtime.enable", {}, sessionId).catch(() => {});
    await this.send("Page.navigate", { url }, sessionId);
    await this.waitLoad(page, this.loadTimeoutMs());
    return page;
  }

  async snapshot(page) {
    const data = await this.evaluate(page, SNAPSHOT_JS);
    page.refs = (data?.refs || []).map((r) => ({ ref: r.ref, cssPath: r.path, tag: r.tag, label: r.label }));
    const head = [`Trang: ${data?.title || ""} (${data?.url || ""}) [pageId: ${page.pageId}] [engine: ${this.engineId}]`];
    if (data?.lines?.length) head.push(...data.lines.slice(1));
    if (data?.bodyText) head.push("", "Nội dung chính:", String(data.bodyText).slice(0, 2500));
    if (page.consoleLogs.length) head.push("", "Console gần đây:", page.consoleLogs.slice(-5).join("\n"));
    return head.join("\n").slice(0, 12000);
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

const cdpBrowsers = {
  chrome: new CdpBrowser("chrome"),
  lightpanda: new CdpBrowser("lightpanda"),
  obscura: new CdpBrowser("obscura"),
};

/* ===== Adapter h5i (CLI theo phiên, KHÔNG phải CDP) =====
   Hai dạng lệnh đã kiểm chứng:
   - wrapper (`h5i`): `h5i browser open <url> --allow <hostname>`,
     `browser snapshot [--delta]`, `browser click @e3`, `browser type @e3 "text"`,
     `browser status`, `browser close` (có thể có cờ --session).
   - engine (`h5i-browser`, vd. github nocompiler-dev/h5i-browser):
     `serve --allow <origin> --control-file <file> <url>` giữ trang, rồi
     `session snapshot|click|type|navigate|screenshot ... --control-file <file>`.
   Dạng được dò một lần bằng `<bin> browser --help` / `--help` rồi cache. */
const h5iPages = new Map(); // pageId -> {pageId, engine:"h5i", flavor, bin, controlFile?, tmpDir?, proc?, sessionName?}
const h5iFlavorCache = new Map(); // bin -> "wrapper" | "engine" | null
const h5iWrapperSessionCache = new Map(); // bin -> boolean
const h5iWrapperShotCache = new Map(); // bin -> boolean

function runCli(bin, args, timeoutMs = 30000) {
  return new Promise((resolve) => {
    execFile(bin, args, { timeout: timeoutMs, maxBuffer: 4 * 1024 * 1024, windowsHide: true }, (err, stdout, stderr) => {
      let code = 0;
      if (err) code = typeof err.code === "number" ? err.code : (err.killed ? 124 : 1);
      resolve({ code, stdout: String(stdout || ""), stderr: String(stderr || ""), error: err ? String(err.message || err) : "" });
    });
  });
}

async function probeH5iFlavor(bin) {
  if (h5iFlavorCache.has(bin)) return h5iFlavorCache.get(bin);
  let flavor = null;
  if (path.basename(bin).includes("h5i-browser")) {
    flavor = "engine";
  } else {
    const asWrapper = await runCli(bin, ["browser", "--help"], 8000);
    if (asWrapper.code === 0) {
      flavor = "wrapper";
    } else {
      const asEngine = await runCli(bin, ["--help"], 8000);
      const help = asEngine.stdout + asEngine.stderr;
      if (/\bserve\b/.test(help) && /\bsession\b/.test(help)) flavor = "engine";
    }
  }
  h5iFlavorCache.set(bin, flavor);
  return flavor;
}

async function h5iWrapperHasSession(bin) {
  if (h5iWrapperSessionCache.has(bin)) return h5iWrapperSessionCache.get(bin);
  const r = await runCli(bin, ["browser", "open", "--help"], 8000);
  const ok = (r.stdout + r.stderr).includes("--session");
  h5iWrapperSessionCache.set(bin, ok);
  return ok;
}

function h5iCommand(page, verbArgs) {
  if (page.flavor === "engine") {
    return [page.bin, ["session", ...verbArgs, "--control-file", page.controlFile]];
  }
  const args = ["browser"];
  if (verbArgs.length && page.sessionName) args.push("--session", page.sessionName);
  args.push(...verbArgs);
  return [page.bin, args];
}

async function h5iExec(page, verbArgs, timeoutMs = 60000) {
  const [bin, args] = h5iCommand(page, verbArgs);
  return runCli(bin, args, timeoutMs);
}

function h5iFailureText(r) {
  const tail = (r.stderr || r.stdout || r.error || "").trim().slice(-600);
  return tail || `mã thoát ${r.code}`;
}

function normalizeH5iRef(ref) {
  const raw = String(ref || "").trim();
  const bare = raw.startsWith("@") ? raw.slice(1) : raw;
  if (!/^e\d+$/.test(bare)) throw new Error(`Mã tham chiếu không hợp lệ cho nhân h5i: ${ref} (kỳ vọng dạng e3 hoặc @e3)`);
  return "@" + bare;
}

function formatH5iSnapshot(page, urlText, body) {
  const text = String(body || "").trim();
  const head = `Trang (h5i): ${urlText || ""} [pageId: ${page.pageId}] [engine: h5i]`;
  return (text ? `${head}\n${text}` : head).slice(0, 12000);
}

async function h5iSnapshotText(page) {
  let r = await h5iExec(page, ["snapshot"]);
  if (r.code !== 0) {
    await sleep(600);
    r = await h5iExec(page, ["snapshot"]);
  }
  if (r.code !== 0) throw new Error(`h5i snapshot thất bại: ${h5iFailureText(r)}`);
  let urlText = "";
  try {
    const st = await h5iExec(page, ["status"], 15000);
    if (st.code === 0) urlText = (st.stdout || "").trim().split("\n")[0].trim();
  } catch {}
  return formatH5iSnapshot(page, urlText, r.stdout);
}

async function h5iClosePage(page) {
  h5iPages.delete(page.pageId);
  if (page.flavor === "engine") {
    try { page.proc?.kill("SIGTERM"); } catch {}
    if (page.tmpDir) { try { fs.rmSync(page.tmpDir, { recursive: true, force: true }); } catch {} }
    return;
  }
  await h5iExec(page, ["close"], 15000).catch(() => {});
}

async function openH5iPage(urlStr) {
  const url = assertPublicUrl(urlStr);
  const u = new URL(url);
  const det = detectEngines().find((d) => d.id === "h5i");
  const bin = det?.bin;
  if (!bin) return null;
  const flavor = await probeH5iFlavor(bin);
  if (!flavor) {
    throw new Error(`Binary tại ${bin} không nhận ra là h5i trình duyệt (thử "<bin> browser --help" và "<bin> --help" đều không khớp cú pháp h5i/h5i-browser đã biết). Kiểm tra lại H5I_BIN/PATH.`);
  }
  const pageId = "page_" + crypto.randomUUID().slice(0, 8);

  if (flavor === "engine") {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "coding-h5i-"));
    const controlFile = path.join(tmpDir, "control.txt");
    const streamFile = path.join(tmpDir, "view.json");
    const proc = spawn(bin, ["serve", "--allow", u.origin, "--control-file", controlFile, "--stream-file", streamFile, url], { stdio: ["ignore", "pipe", "pipe"] });
    const page = { pageId, engine: "h5i", flavor, bin, controlFile, tmpDir, proc, sessionName: null };
    let tail = "";
    proc.stdout?.on("data", (d) => { tail = (tail + String(d)).slice(-1000); });
    proc.stderr?.on("data", (d) => { tail = (tail + String(d)).slice(-1000); });
    h5iPages.set(pageId, page);
    const deadline = Date.now() + 20000;
    let ready = false;
    while (Date.now() < deadline) {
      if (proc.exitCode !== null) break;
      try { if (fs.readFileSync(controlFile, "utf8").trim()) { ready = true; break; } } catch {}
      await sleep(200);
    }
    if (!ready) {
      h5iPages.delete(pageId);
      try { proc.kill("SIGKILL"); } catch {}
      try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
      throw new Error(`h5i serve không sẵn sàng trong 20s${tail.trim() ? `: ${tail.trim().slice(-300)}` : ""}`);
    }
    return page;
  }

  // flavor wrapper: nếu không có --session thì wrapper chỉ giữ một phiên — mở trang mới đóng trang cũ.
  const hasSession = await h5iWrapperHasSession(bin);
  const page = { pageId, engine: "h5i", flavor, bin, controlFile: null, tmpDir: null, proc: null, sessionName: hasSession ? pageId : null };
  if (!hasSession) {
    for (const old of [...h5iPages.values()]) {
      if (old.flavor === "wrapper") await h5iClosePage(old);
    }
  }
  const [b, args] = h5iCommand(page, ["open", url, "--allow", u.host]);
  const r = await runCli(b, args, 90000);
  if (r.code !== 0) throw new Error(`h5i browser open thất bại: ${h5iFailureText(r)}`);
  h5iPages.set(pageId, page);
  return page;
}

/* Tìm trang theo pageId ở mọi nhân; ném lỗi rõ ràng nếu không thấy. */
function findPageRecord(pageId) {
  const id = String(pageId || "");
  for (const b of Object.values(cdpBrowsers)) {
    const page = b.pages.get(id);
    if (page) return { kind: "cdp", engine: b.engineId, browser: b, page };
  }
  const h5iPage = h5iPages.get(id);
  if (h5iPage) return { kind: "h5i", engine: "h5i", page: h5iPage };
  throw new Error(`Không tìm thấy trang đã mở: ${pageId}`);
}

async function browserOpen(url, engine) {
  assertPublicUrl(url); // chặn host nội bộ/metadata trước mọi thứ, ở mọi nhân
  const detected = detectEngines();
  const availableIds = detected.filter((d) => d.available).map((d) => d.id);
  let chosen;
  try {
    chosen = chooseEngine(engine, availableIds);
  } catch (e) {
    return e.message;
  }
  if (!chosen) return noEngineMessage(engine, detected);

  if (chosen === "h5i") {
    let page;
    try {
      page = await openH5iPage(url);
    } catch (e) {
      return `Mở trang bằng nhân "h5i" thất bại: ${e?.message || e}`;
    }
    if (!page) return noEngineMessage(engine, detected);
    try {
      return await h5iSnapshotText(page);
    } catch (e) {
      await h5iClosePage(page).catch(() => {});
      return `Đã mở trang bằng nhân "h5i" nhưng chụp cấu trúc trang thất bại: ${e?.message || e}`;
    }
  }

  const b = cdpBrowsers[chosen];
  let page;
  try {
    page = await b.openPage(url);
  } catch (e) {
    return `Mở trang bằng nhân "${chosen}" thất bại: ${e?.message || e}`;
  }
  if (!page) {
    return `Nhân "${chosen}" đã được phát hiện nhưng khởi chạy thất bại${b.launchError ? `: ${b.launchError}` : ""}. Hãy báo rõ điều này cho người dùng; thử lại hoặc chọn nhân khác bằng tham số engine.`;
  }
  try {
    return await b.snapshot(page);
  } catch (e) {
    try { await b.send("Target.closeTarget", { targetId: page.targetId }).catch(() => {}); b.pages.delete(page.pageId); } catch {}
    return `Đã mở trang bằng nhân "${chosen}" nhưng chụp cấu trúc trang thất bại: ${e?.message || e}`;
  }
}

async function browserSnapshot(pageId) {
  const rec = findPageRecord(pageId);
  if (rec.kind === "h5i") return await h5iSnapshotText(rec.page);
  return await rec.browser.snapshot(rec.page);
}

async function browserAct(args) {
  const rec = findPageRecord(args?.pageId);
  const action = String(args?.action || "");

  if (rec.kind === "h5i") {
    const page = rec.page;
    if (action === "navigate") {
      const url = assertPublicUrl(args?.value || "");
      const u = new URL(url);
      let r;
      if (page.flavor === "engine") {
        r = await h5iExec(page, ["navigate", url], 90000);
      } else {
        const [b, a] = h5iCommand(page, ["open", url, "--allow", u.host]);
        r = await runCli(b, a, 90000);
      }
      if (r.code !== 0) throw new Error(`h5i navigate thất bại: ${h5iFailureText(r)}`);
      return await h5iSnapshotText(page);
    }
    if (action !== "click" && action !== "type") throw new Error(`Hành động không hợp lệ: ${action}`);
    const ref = normalizeH5iRef(args?.ref);
    const r = action === "click"
      ? await h5iExec(page, ["click", ref])
      : await h5iExec(page, ["type", ref, String(args?.value || "")]);
    if (r.code !== 0) throw new Error(`h5i ${action} thất bại: ${h5iFailureText(r)}`);
    await sleep(800);
    return await h5iSnapshotText(page);
  }

  const b = rec.browser;
  const page = rec.page;
  if (action === "navigate") {
    const url = assertPublicUrl(args?.value || "");
    await b.send("Page.navigate", { url }, page.sessionId);
    await b.waitLoad(page, b.loadTimeoutMs());
    return await b.snapshot(page);
  }
  if (action !== "click" && action !== "type") throw new Error(`Hành động không hợp lệ: ${action}`);
  const ref = page.refs.find((r) => r.ref === String(args?.ref || ""));
  if (!ref) throw new Error(`Không tìm thấy phần tử ${args?.ref} trong bản chụp gần nhất — hãy chụp lại trang bằng browser_snapshot`);
  const pathJson = JSON.stringify(ref.cssPath);
  if (action === "click") {
    await b.evaluate(page, `(() => { const el = document.querySelector(${pathJson}); if (!el) return 'not-found'; el.scrollIntoView(); el.click(); return 'clicked'; })()`);
  } else {
    const valJson = JSON.stringify(String(args?.value || ""));
    await b.evaluate(page, `(() => {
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
  await sleep(800);
  return await b.snapshot(page);
}

async function browserScreenshot(args, workspaceRoot) {
  const rec = findPageRecord(args?.pageId);

  if (rec.kind === "h5i") {
    const page = rec.page;
    const { abs: dirAbs } = tools.resolveInWorkspace(workspaceRoot, "screenshots");
    fs.mkdirSync(dirAbs, { recursive: true });
    const fileName = `browser-${new Date().toISOString().replace(/[:.]/g, "-")}.png`;
    const abs = path.join(dirAbs, fileName);
    if (page.flavor === "wrapper") {
      if (!h5iWrapperShotCache.has(page.bin)) {
        const probe = await runCli(page.bin, ["browser", "screenshot", "--help"], 8000);
        h5iWrapperShotCache.set(page.bin, probe.code === 0);
      }
      if (!h5iWrapperShotCache.get(page.bin)) {
        return `Nhân h5i (dạng wrapper) chưa hỗ trợ chụp màn hình qua CLI hiện có nên không tạo được ảnh. Hãy dùng browser_snapshot để đọc cấu trúc trang, hoặc mở trang bằng nhân chrome/lightpanda/obscura nếu cần ảnh chụp.`;
      }
    }
    const r = await h5iExec(page, ["screenshot", "--path", abs], 60000);
    if (r.code !== 0) throw new Error(`h5i screenshot thất bại: ${h5iFailureText(r)}`);
    if (!isFile(abs)) throw new Error("h5i báo chụp xong nhưng không thấy file ảnh");
    return `Đã lưu ảnh chụp màn hình tại screenshots/${fileName}. Dùng read với path="screenshots/${fileName}" để xem nếu bạn đọc được ảnh.`;
  }

  const b = rec.browser;
  const page = rec.page;
  let r;
  try {
    r = await b.send("Page.captureScreenshot", { format: "png" }, page.sessionId);
  } catch (e) {
    throw new Error(`Nhân "${b.engineId}" chưa hỗ trợ chụp màn hình hoặc chụp thất bại: ${e?.message || e}`);
  }
  if (!r.data) throw new Error(`Nhân "${b.engineId}" chưa hỗ trợ chụp màn hình (CDP không trả dữ liệu ảnh)`);
  const { abs: dirAbs } = tools.resolveInWorkspace(workspaceRoot, "screenshots");
  fs.mkdirSync(dirAbs, { recursive: true });
  const fileName = `browser-${new Date().toISOString().replace(/[:.]/g, "-")}.png`;
  const abs = path.join(dirAbs, fileName);
  fs.writeFileSync(abs, Buffer.from(r.data, "base64"));
  return `Đã lưu ảnh chụp màn hình tại screenshots/${fileName}. Dùng read với path="screenshots/${fileName}" để xem nếu bạn đọc được ảnh.`;
}

async function browserClose(args) {
  if (!args?.pageId) {
    for (const b of Object.values(cdpBrowsers)) b.closeAll();
    for (const page of [...h5iPages.values()]) await h5iClosePage(page).catch(() => {});
    return "Đã đóng toàn bộ trình duyệt headless.";
  }
  const pageId = String(args.pageId);
  const rec = findPageRecord(pageId);
  if (rec.kind === "h5i") {
    await h5iClosePage(rec.page);
    return `Đã đóng trang ${pageId}.`;
  }
  await rec.browser.send("Target.closeTarget", { targetId: rec.page.targetId }).catch(() => {});
  rec.browser.pages.delete(pageId);
  return `Đã đóng trang ${pageId}.`;
}

function browserAvailable() {
  return detectEngines().some((d) => d.available);
}

export {
  BROWSER_TOOLS, NO_BROWSER_TEXT, findBrowserExecutable, browserAvailable,
  browserOpen, browserSnapshot, browserAct, browserScreenshot, browserClose, assertPublicUrl,
  detectEngines, chooseEngine, ENGINE_ORDER,
};
