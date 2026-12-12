// Kiểm thử tối thiểu cho mcp-echo: khởi động server.mjs như tiến trình con,
// gửi vài thông điệp JSON-RPC qua stdin, đọc phản hồi stdout theo dòng.
// Chạy: node test-server.mjs — in PASS/FAIL cho từng ca rồi thoát.
import { spawn } from "node:child_process";
import readline from "node:readline";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const proc = spawn(process.execPath, [path.join(here, "server.mjs")], { stdio: ["pipe", "pipe", "pipe"] });

const pending = new Map();
const rl = readline.createInterface({ input: proc.stdout, terminal: false });
rl.on("line", (line) => {
  let msg;
  try { msg = JSON.parse(line); } catch { return; }
  if (msg.id != null && pending.has(msg.id)) {
    pending.get(msg.id)(msg);
    pending.delete(msg.id);
  }
});

function call(id, method, params) {
  return new Promise((resolve) => {
    pending.set(id, resolve);
    proc.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
  });
}

const checks = [];
function check(name, ok) {
  checks.push(`${ok ? "PASS" : "FAIL"} ${name}`);
}

const init = await call(1, "initialize", { protocolVersion: "2024-11-05" });
check("initialize trả serverInfo", init.result?.serverInfo?.name === "mcp-echo-example");

const list = await call(2, "tools/list", {});
const names = (list.result?.tools || []).map((t) => t.name).join(",");
check("tools/list có echo và reverse", names === "echo,reverse");

const echo = await call(3, "tools/call", { name: "echo", arguments: { text: "xin chào" } });
check("echo lặp lại văn bản", echo.result?.content?.[0]?.text === "echo: xin chào");

const rev = await call(4, "tools/call", { name: "reverse", arguments: { text: "abc" } });
check("reverse đảo ngược chuỗi", rev.result?.content?.[0]?.text === "cba");

proc.stdin.end();
proc.kill();
console.log(checks.join("\n"));
if (checks.some((c) => c.startsWith("FAIL"))) process.exitCode = 1;
