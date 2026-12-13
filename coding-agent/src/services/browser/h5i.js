"use strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { execFile, spawn } from "node:child_process";
import { assertPublicUrl, detectEngines, sleep } from "./launch.js";
/*    Hai dạng lệnh đã kiểm chứng:
   - wrapper (`h5i`): `h5i browser open <url> --allow <hostname>`,
     `browser snapshot [--delta]`, `browser click @e3`, `browser type @e3 "text"`,
     `browser status`, `browser close` (có thể có cờ --session).
   - engine (`h5i-browser`, vd. github nocompiler-dev/h5i-browser):
     `serve --allow <origin> --control-file <file> <url>` giữ trang, rồi
     `session snapshot|click|type|navigate|screenshot ... --control-file <file>`.
   Dạng được dò một lần bằng `<bin> browser --help` / `--help` rồi cache. */
export const h5iPages = new Map(); // pageId -> {pageId, engine:"h5i", flavor, bin, controlFile?, tmpDir?, proc?, sessionName?}
export const h5iFlavorCache = new Map(); // bin -> "wrapper" | "engine" | null
export const h5iWrapperSessionCache = new Map(); // bin -> boolean
export const h5iWrapperShotCache = new Map(); // bin -> boolean

export function runCli(bin, args, timeoutMs = 30000) {
  return new Promise((resolve) => {
    execFile(bin, args, { timeout: timeoutMs, maxBuffer: 4 * 1024 * 1024, windowsHide: true }, (err, stdout, stderr) => {
      let code = 0;
      if (err) code = typeof err.code === "number" ? err.code : (err.killed ? 124 : 1);
      resolve({ code, stdout: String(stdout || ""), stderr: String(stderr || ""), error: err ? String(err.message || err) : "" });
    });
  });
}

export async function probeH5iFlavor(bin) {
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

export async function h5iWrapperHasSession(bin) {
  if (h5iWrapperSessionCache.has(bin)) return h5iWrapperSessionCache.get(bin);
  const r = await runCli(bin, ["browser", "open", "--help"], 8000);
  const ok = (r.stdout + r.stderr).includes("--session");
  h5iWrapperSessionCache.set(bin, ok);
  return ok;
}

export function h5iCommand(page, verbArgs) {
  if (page.flavor === "engine") {
    return [page.bin, ["session", ...verbArgs, "--control-file", page.controlFile]];
  }
  const args = ["browser"];
  if (verbArgs.length && page.sessionName) args.push("--session", page.sessionName);
  args.push(...verbArgs);
  return [page.bin, args];
}

export async function h5iExec(page, verbArgs, timeoutMs = 60000) {
  const [bin, args] = h5iCommand(page, verbArgs);
  return runCli(bin, args, timeoutMs);
}

export function h5iFailureText(r) {
  const tail = (r.stderr || r.stdout || r.error || "").trim().slice(-600);
  return tail || `mã thoát ${r.code}`;
}

export function normalizeH5iRef(ref) {
  const raw = String(ref || "").trim();
  const bare = raw.startsWith("@") ? raw.slice(1) : raw;
  if (!/^e\d+$/.test(bare)) throw new Error(`Mã tham chiếu không hợp lệ cho nhân h5i: ${ref} (kỳ vọng dạng e3 hoặc @e3)`);
  return "@" + bare;
}

export function formatH5iSnapshot(page, urlText, body) {
  const text = String(body || "").trim();
  const head = `Trang (h5i): ${urlText || ""} [pageId: ${page.pageId}] [engine: h5i]`;
  return (text ? `${head}\n${text}` : head).slice(0, 12000);
}

export async function h5iSnapshotText(page) {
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

export async function h5iClosePage(page) {
  h5iPages.delete(page.pageId);
  if (page.flavor === "engine") {
    try { page.proc?.kill("SIGTERM"); } catch {}
    if (page.tmpDir) { try { fs.rmSync(page.tmpDir, { recursive: true, force: true }); } catch {} }
    return;
  }
  await h5iExec(page, ["close"], 15000).catch(() => {});
}

export async function openH5iPage(urlStr) {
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
    const page = { pageId, engine: "h5i", flavor, bin, controlFile, tmpDir, proc, sessionName: null, url: String(url), title: "" };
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
  const page = { pageId, engine: "h5i", flavor, bin, controlFile: null, tmpDir: null, proc: null, sessionName: hasSession ? pageId : null, url: String(url), title: "" };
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
