import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const RUNNER = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..",
  "coding-agent", "src", "services", "execute-runner.js");

/* Chạy runner thật và đóng vai tiến trình cha: trả lời cầu nối tools.*
   bằng văn bản cố định, thu thông điệp done/error cuối. */
function runSnippet(code) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ["--disable-proto=delete", RUNNER], {
      stdio: ["pipe", "pipe", "pipe"],
    });
    let buf = "";
    const timer = setTimeout(() => { child.kill("SIGKILL"); reject(new Error("runner quá thời gian")); }, 20000);
    child.stdout.on("data", (d) => {
      buf += d.toString("utf8");
      for (const line of buf.split("\n")) {
        if (!line.trim()) continue;
        let msg;
        try { msg = JSON.parse(line); } catch { continue; }
        if (msg.type === "call") {
          child.stdin.write(JSON.stringify({ type: "result", id: msg.id, text: "kết-quả-cầu-nối" }) + "\n");
        } else if (msg.type === "done" || msg.type === "error") {
          clearTimeout(timer);
          child.kill("SIGKILL");
          resolve(msg);
        }
      }
      buf = "";
    });
    child.stderr.on("data", () => {});
    child.on("error", (e) => { clearTimeout(timer); reject(e); });
    child.stdin.write(JSON.stringify({ type: "init", code }) + "\n");
  });
}

test("execute runner: tools.* qua cầu nối vẫn hoạt động", async () => {
  const msg = await runSnippet(`const r = await tools.read({ path: "a.txt" }); return r;`);
  assert.equal(msg.type, "done", JSON.stringify(msg));
  assert.match(String(msg.result), /kết-quả-cầu-nối/);
});

test("execute runner: thoát sandbox qua tools.read.constructor bị chặn", async () => {
  const msg = await runSnippet(`return tools.read.constructor("return process.pid")();`);
  assert.equal(msg.type, "error", JSON.stringify(msg));
  assert.match(String(msg.message), /code generation|EvalError|not allowed/i);
});

test("execute runner: eval và truy cập process trực tiếp bị chặn", async () => {
  const msg = await runSnippet(`return eval("1+1");`);
  assert.equal(msg.type, "error", JSON.stringify(msg));
  const msg2 = await runSnippet(`return typeof process;`);
  assert.equal(msg2.type, "done", JSON.stringify(msg2));
  assert.match(String(msg2.result), /undefined/);
});
