"use strict";
/* Chạy dev cho máy chủ Nest.js: biên dịch TypeScript một lần, sau đó
   tsc --watch biên dịch lại khi sửa mã .ts và node --watch khởi động
   lại tiến trình máy chủ khi dist/ hoặc lõi JS thay đổi. */
import { spawn, spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const tscBin = path.join(root, "node_modules", "typescript", "bin", "tsc");

const build = spawnSync(process.execPath, [tscBin, "-p", "tsconfig.json"], { cwd: root, stdio: "inherit" });
if (build.status !== 0) process.exit(build.status ?? 1);
spawnSync(process.execPath, [path.join(root, "scripts", "prepare-dist.mjs")], { cwd: root, stdio: "inherit" });

const watcher = spawn(process.execPath, [tscBin, "-p", "tsconfig.json", "--watch", "--preserveWatchOutput"], {
  cwd: root, stdio: "inherit",
});
const server = spawn(process.execPath, ["--watch", "dist/main.js"], { cwd: root, stdio: "inherit", env: process.env });

let stopping = false;
function shutdown(code = 0) {
  if (stopping) return;
  stopping = true;
  try { watcher.kill("SIGTERM"); } catch {}
  try { server.kill("SIGTERM"); } catch {}
  setTimeout(() => process.exit(code), 300).unref();
}
process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));
watcher.on("exit", (code) => { if (!stopping && code) shutdown(code); });
server.on("exit", (code) => { if (!stopping && code) shutdown(code); });
