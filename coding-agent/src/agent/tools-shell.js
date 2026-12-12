"use strict";
import fs from "node:fs";
import { spawn } from "node:child_process";
import { resolveInWorkspace } from "./tools-core.js";
/* PTY thật qua tiện ích script của util-linux (không cần biên dịch node-pty):
   chương trình con nhìn thấy terminal thật (isatty, màu sắc, tương tác hai
   chiều qua stdin). script trả nguyên exit code của lệnh nhờ cờ -e. */
export const SCRIPT_BIN = fs.existsSync("/usr/bin/script") ? "/usr/bin/script" : null;
export function shellJoin(argv) {
  return argv.map((tok) => {
    const s = String(tok);
    return /^[A-Za-z0-9_@%+=:,./-]+$/.test(s) ? s : "'" + s.replace(/'/g, "'\\''") + "'";
  }).join(" ");
}
export function stripAnsi(text) {
  return String(text)
    .replace(/\x1b\][^\x07\x1b]*(\x07|\x1b\\)/g, "")
    .replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, "")
    .replace(/\x1b[@-Z\\-_]/g, "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n");
}
export function usePtyFor(args) {
  return args?.pty !== false && args?.pty !== "false" && !!SCRIPT_BIN;
}

/* Chạy lệnh không qua shell (execFile): workdir phải nằm trong workspace, timeout tuỳ chỉnh (mặc định 120s, trần 600s), output cắt đuôi. */
/* Nạp node-pty lười (cùng thư viện OpenCode dùng) và dùng ngay khi nạp được;
   trên đĩa FUSE của điện thoại, addon native không nạp được nên sẽ tự rơi
   xuống script — cả hai đều là PTY thật. */
let nodePtyPromise = null;
let nodePtyLoaded = null;
export function loadNodePty() {
  if (!nodePtyPromise) {
    nodePtyPromise = import("@lydell/node-pty")
      .then((m) => { nodePtyLoaded = m?.default || m; return nodePtyLoaded; })
      .catch(() => { nodePtyLoaded = null; return null; });
  }
  return nodePtyPromise;
}
loadNodePty();

/* Khởi tạo một tiến trình có quản lý: trả về {write, kill, done}.
   Thứ tự ưu tiên PTY: node-pty -> script -> (không PTY) spawn trực tiếp. */
export function spawnManaged({ argv, cwd, env, timeoutMs, usePty, onData }) {
  let resolveDone;
  const done = new Promise((res) => { resolveDone = res; });
  let settled = false;
  let timer = null;
  let handle = null;
  const finish = (code, signal) => {
    if (settled) return;
    settled = true;
    if (timer) clearTimeout(timer);
    resolveDone({ code, signal: signal || null });
  };
  const armTimer = () => {
    timer = setTimeout(() => { try { handle?.kill("SIGKILL"); } catch {} }, timeoutMs);
    timer.unref?.();
  };
  const fromChild = (child) => {
    armTimer();
    child.stdout?.on("data", onData);
    child.stderr?.on("data", onData);
    child.on("error", (e) => { onData(`Lỗi chạy lệnh: ${e.message}`); finish(1, null); });
    child.on("close", (code, signal) => finish(code, signal));
    return {
      write: (d) => { try { child.stdin?.write(d); } catch {} },
      kill: (s) => { try { child.kill(s); } catch {} },
      done,
    };
  };
  if (usePty && nodePtyLoaded?.spawn) {
    try {
      const proc = nodePtyLoaded.spawn(argv[0], argv.slice(1), { name: "xterm-256color", cols: 120, rows: 30, cwd, env });
      armTimer();
      proc.onData(onData);
      proc.onExit((e) => finish(e.exitCode, e.signal || null));
      handle = {
        write: (d) => { try { proc.write(d); } catch {} },
        kill: (s) => { try { proc.kill(s); } catch {} },
      };
      return { ...handle, done };
    } catch { /* rơi xuống script bên dưới */ }
  }
  if (usePty && SCRIPT_BIN) {
    handle = fromChild(spawn(SCRIPT_BIN, ["-qec", shellJoin(argv), "/dev/null"], { cwd, env, timeout: timeoutMs, maxBuffer: 1024 * 1024 }));
    return handle;
  }
  handle = fromChild(spawn(argv[0], argv.slice(1), { cwd, env, timeout: timeoutMs, maxBuffer: 1024 * 1024 }));
  return handle;
}

export async function runCommand(rootReal, args) {
  let cwd = rootReal;
  try { cwd = resolveInWorkspace(rootReal, args?.workdir || ".").abs; }
  catch (e) { return Promise.resolve(`Lỗi: ${e.message}`); }
  const timeoutMs = Math.min(600000, Math.max(1000, Math.floor(Number(args?.timeout) || 120000)));
  let argv;
  if (Array.isArray(args?.args) && args.args.length)
    argv = [String(args.command), ...args.args.map(String)];
  else {
    const raw = String(args?.command || "");
    argv = [];
    const tokenRe = /"([^"]*)"|'([^']*)'|(\S+)/g;
    let m;
    while ((m = tokenRe.exec(raw))) argv.push(m[1] ?? m[2] ?? m[3]);
  }
  if (!argv.length) return "Lỗi: thiếu lệnh.";
  const env = { PATH: process.env.PATH || "", NODE_NO_WARNINGS: "1" };
  const usePty = usePtyFor(args);
  if (usePty) env.TERM = "xterm-256color";
  let out = "";
  const proc = spawnManaged({ argv, cwd, env, timeoutMs, usePty, onData: (d) => { out += d; } });
  const { code, signal } = await proc.done;
  const cleaned = usePty ? stripAnsi(out) : out;
  const tail = cleaned.slice(-8000);
  return `exit code: ${code}${signal ? ` (signal ${signal})` : ""}\n${tail}`.trim();
}
