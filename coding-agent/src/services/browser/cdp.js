"use strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import { SNAPSHOT_JS } from "./snapshot.js";
import { findBrowserExecutable, detectEngines, getFreePort, sleep, assertPublicUrl } from "./launch.js";
export class CdpBrowser {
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
    const page = { pageId, engine: this.engineId, targetId, sessionId, refs: [], consoleLogs: [], _loadResolve: null, url: String(url || ""), title: "" };
    this.pages.set(pageId, page);
    await this.send("Page.enable", {}, sessionId).catch(() => {});
    await this.send("Runtime.enable", {}, sessionId).catch(() => {});
    await this.send("Page.navigate", { url }, sessionId);
    await this.waitLoad(page, this.loadTimeoutMs());
    return page;
  }

  async snapshot(page) {
    const data = await this.evaluate(page, SNAPSHOT_JS);
    if (data?.url) page.url = data.url;
    if (data?.title) page.title = data.title;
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

export const cdpBrowsers = {
  chrome: new CdpBrowser("chrome"),
  lightpanda: new CdpBrowser("lightpanda"),
  obscura: new CdpBrowser("obscura"),
};

