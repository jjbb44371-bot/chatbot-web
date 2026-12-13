"use strict";
/* ===== Runner cho công cụ execute (Code Mode) =====
   Tiến trình con cách ly: nhận đoạn code JS của model ở dòng đầu (stdin),
   chạy nó trong vm với đối tượng `tools` duy nhất. Mọi lời gọi tools.* được
   gửi về tiến trình cha qua stdout (NDJSON) để cha áp cổng quyền rồi trả kết
   quả qua stdin. Code của model KHÔNG có require/process/fs/mạng trực tiếp. */
import vm from "node:vm";
import readline from "node:readline";

const pending = new Map();
let seq = 0;
const logs = [];

function send(obj) {
  process.stdout.write(JSON.stringify(obj) + "\n");
}
function bridgeCall(name, args) {
  return new Promise((resolve) => {
    const id = "c" + ++seq;
    pending.set(id, resolve);
    send({ type: "call", id, name, args: args || {} });
  });
}
function serialize(value) {
  if (value === undefined) return null;
  try {
    const s = JSON.stringify(value);
    return s === undefined ? String(value) : s.slice(0, 12000);
  } catch {
    return String(value).slice(0, 12000);
  }
}

async function runUserCode(code) {
  /* Các hàm tools.* và console được TẠO bên trong realm của vm (khép kín
     nhận hàm cầu nối của host qua tham số của script khởi tạo, rồi xoá
     khỏi global). Nhờ vậy tools.read.constructor là Function của realm
     vm — bị codeGeneration{strings:false} chặn — thay vì Function của
     host vốn mở đường thoát sandbox tới process của tiến trình cha. */
  const sandbox = {
    __bridge: (name, args) => bridgeCall(name, args),
    __log: (parts) => logs.push(
      parts.map((x) => typeof x === "string" ? x : serialize(x)).join(" ").slice(0, 500)),
  };
  const ctx = vm.createContext(sandbox, { codeGeneration: { strings: false, wasm: false } });
  vm.runInContext(`(function (bridge, log) {
    const call = (name) => (a) => bridge(name, a || {});
    globalThis.tools = {
      read: call("read"), glob: call("glob"), grep: call("grep"),
      edit: call("edit"), write: call("write"), patch: call("patch"),
      shell: call("shell"), websearch: call("websearch"), webfetch: call("webfetch"),
      team_task_create: call("team_task_create"), team_task_list: call("team_task_list"),
      team_task_update: call("team_task_update"), team_task_claim: call("team_task_claim"),
      team_send_message: call("team_send_message"), team_read_inbox: call("team_read_inbox"),
    };
    globalThis.console = { log: (...a) => log(a) };
  })(__bridge, __log)`, ctx);
  delete sandbox.__bridge;
  delete sandbox.__log;
  const fn = vm.runInContext(`(async (tools) => {\n${code}\n})`, ctx);
  return await fn(sandbox.tools);
}

const rl = readline.createInterface({ input: process.stdin, terminal: false });
let started = false;
rl.on("line", (line) => {
  let msg;
  try { msg = JSON.parse(line); } catch { return; }
  if (msg.type === "init" && !started) {
    started = true;
    runUserCode(String(msg.code || ""))
      .then((result) => send({ type: "done", result: serialize(result), logs: logs.slice(-30) }))
      .catch((e) => send({ type: "error", message: String(e?.message || e).slice(0, 800), logs: logs.slice(-30) }));
    return;
  }
  if (msg.type === "result" && pending.has(msg.id)) {
    const resolve = pending.get(msg.id);
    pending.delete(msg.id);
    resolve(typeof msg.text === "string" ? msg.text.slice(0, 16000) : "");
  }
});
