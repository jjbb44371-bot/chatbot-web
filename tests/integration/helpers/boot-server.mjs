// Spawn tiến trình `node dist/main.js` (máy chủ Nest.js đã biên dịch) thật
// cho từng test file, trên cổng
// trống ngẫu nhiên (không bao giờ dùng 8080), với env riêng:
//   PORT=<cổng trống>, HOST=127.0.0.1, NVIDIA_API_KEY=test-mock-key,
//   PROVIDER_BASE_URL_NVIDIA=<mock>/v1, mọi *_API_KEY khác bị xoá trắng
//   (kể cả key thật trong tiến trình cha / .env — dotenv không ghi đè env
//   đã đặt sẵn, nên env con này thắng).
// Lưu ý: mã nguồn hiện không hỗ trợ env đổi thư mục dữ liệu (DB đường dẫn
// cố định data/chatbot.db + coding-agent/data/coding.db, bộ nhớ ở
// coding-agent/data/memory/<userId>/) — test dùng DB mặc định nhưng phải
// dọn tài khoản/phiên của mình qua helpers/cleanup.mjs sau khi stop().
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const PROJECT_ROOT = path.resolve(__dirname, "..", "..", "..");

export function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.once("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* Máy chủ Nest.js phải được biên dịch trước khi chạy: nếu dist/main.js
   thiếu hoặc cũ hơn mã TypeScript mới nhất thì dựng lại tại chỗ. */
let builtChecked = false;
function ensureBuilt() {
  if (builtChecked) return;
  builtChecked = true;
  const mainJs = path.join(PROJECT_ROOT, "dist", "main.js");
  let newestTs = 0;
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith(".ts")) newestTs = Math.max(newestTs, fs.statSync(p).mtimeMs);
    }
  };
  walk(path.join(PROJECT_ROOT, "src"));
  if (fs.existsSync(mainJs) && fs.statSync(mainJs).mtimeMs >= newestTs) return;
  const tscBin = path.join(PROJECT_ROOT, "node_modules", "typescript", "bin", "tsc");
  const r = spawnSync(process.execPath, [tscBin, "-p", "tsconfig.json"], { cwd: PROJECT_ROOT, stdio: "inherit" });
  if (r.status !== 0) throw new Error("Biên dịch TypeScript cho máy chủ Nest.js thất bại");
  spawnSync(process.execPath, [path.join(PROJECT_ROOT, "scripts", "prepare-dist.mjs")], { cwd: PROJECT_ROOT, stdio: "inherit" });
}

function waitForExit(child, timeoutMs) {
  if (child.exitCode !== null || child.signalCode) return Promise.resolve(true);
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(false), timeoutMs);
    child.once("exit", () => { clearTimeout(timer); resolve(true); });
  });
}

export async function bootServer({ mockUrl = null, extraEnv = {}, startupTimeoutMs = 240000 } = {}) {
  ensureBuilt();
  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;

  const env = { ...process.env };
  for (const key of Object.keys(env)) {
    if (/_API_KEYS?$/.test(key)) delete env[key];
  }
  Object.assign(env, extraEnv);
  env.PORT = String(port);
  env.HOST = "127.0.0.1";
  env.NODE_ENV = "test";
  env.NVIDIA_API_KEY = "test-mock-key";
  if (mockUrl) {
    const trimmed = String(mockUrl).replace(/\/+$/, "");
    env.PROVIDER_BASE_URL_NVIDIA = trimmed.endsWith("/v1") ? trimmed : `${trimmed}/v1`;
  }

  const child = spawn(process.execPath, ["dist/main.js"], {
    cwd: PROJECT_ROOT,
    env,
    stdio: ["ignore", "pipe", "pipe"],
  });
  const logs = [];
  const keep = (chunk) => {
    for (const line of String(chunk).split(/\r?\n/)) {
      if (line) logs.push(line);
      if (logs.length > 300) logs.splice(0, logs.length - 300);
    }
  };
  child.stdout.on("data", keep);
  child.stderr.on("data", keep);

  let stopped = false;
  const stop = async () => {
    if (stopped) return;
    stopped = true;
    if (child.exitCode !== null || child.signalCode) return;
    try { child.kill("SIGTERM"); } catch {}
    if (!(await waitForExit(child, 5000))) {
      try { child.kill("SIGKILL"); } catch {}
      await waitForExit(child, 5000);
    }
  };

  const deadline = Date.now() + startupTimeoutMs;
  let lastError = null;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) break;
    try {
      const res = await fetch(`${baseUrl}/api/health`, { signal: AbortSignal.timeout(3000) });
      if (res.ok) {
        await res.text().catch(() => "");
        return { baseUrl, port, child, logs, stop };
      }
      lastError = new Error(`HTTP ${res.status}`);
      await res.text().catch(() => "");
    } catch (e) {
      lastError = e;
    }
    await sleep(150);
  }

  const tail = logs.slice(-30).join("\n");
  await stop().catch(() => {});
  throw new Error(
    `Server con không khởi động được trên ${baseUrl} trong ${startupTimeoutMs}ms ` +
    `(lỗi cuối: ${lastError?.message || "?"}, exit=${child.exitCode})\n--- log server ---\n${tail}`,
  );
}
