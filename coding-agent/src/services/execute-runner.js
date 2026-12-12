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
const tools = {
  read: (a) => bridgeCall("read", a),
  glob: (a) => bridgeCall("glob", a),
  grep: (a) => bridgeCall("grep", a),
  edit: (a) => bridgeCall("edit", a),
  write: (a) => bridgeCall("write", a),
  patch: (a) => bridgeCall("patch", a),
  shell: (a) => bridgeCall("shell", a),
  websearch: (a) => bridgeCall("websearch", a),
  webfetch: (a) => bridgeCall("webfetch", a),
};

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
  const sandbox = {
    tools,
    console: {
      log: (...a) => logs.push(a.map((x) => typeof x === "string" ? x : serialize(x)).join(" ").slice(0, 500)),
    },
  };
  const ctx = vm.createContext(sandbox, { codeGeneration: { strings: false, wasm: false } });
  const fn = vm.runInContext(`(async (tools) => {\n${code}\n})`, ctx);
  return await fn(tools);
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
