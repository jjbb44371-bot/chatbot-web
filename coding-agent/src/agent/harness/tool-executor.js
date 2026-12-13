"use strict";
/* ===== Agent Harness: thực thi công cụ qua cầu nối execute (Code Mode) =====
   Đoạn code của model chạy trong tiến trình con cách ly (execute-runner.js);
   mọi lời gọi tools.* từ trong đoạn code quay về đây để qua cổng quyền và
   duyệt như lời gọi trực tiếp. */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawn as spawnChild } from "node:child_process";
import readlineMod from "node:readline";
import { fileURLToPath } from "node:url";
import { evaluatePermission, isPathOutsideWorkspace } from "../permissions.js";
import * as toolsMod from "../tools.js";
import { searchWeb, fetchWebPage } from "../../services/search.js";
import { waitApproval } from "./pending.js";
import { summarizeArgs } from "./narration.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const EXECUTE_RUNNER_PATH = path.join(__dirname, "..", "..", "services", "execute-runner.js");

async function executeBridgeCall(name, args, ctx) {
  const { emit, signal, profile, permissionMode, workspaceRoot, undoSink, teamCall } = ctx;
  if (name.startsWith("team_")) {
    if (typeof teamCall !== "function") return "Chưa có agent team nào đang hoạt động trong phiên này.";
    try { return String(await teamCall(name, args)); }
    catch (e) { return `Lỗi: ${e.message}`; }
  }
  let preview = null;
  let diff = null;
  try {
    if (name === "edit" || name === "write") { preview = toolsMod.previewEdit(workspaceRoot, name, args); diff = preview.diff; }
    else if (name === "patch") { preview = toolsMod.previewPatch(workspaceRoot, String(args.patch || "")); diff = preview.diff; }
  } catch (e) { return `Lỗi: ${e.message}`; }
  const perm = evaluatePermission(name, args, { profile, mode: permissionMode, workspaceRoot });
  if (perm.effect === "deny") return `Bị chặn bởi quyền: ${perm.reason || "không được phép"}`;
  if (perm.effect === "ask") {
    const approvalId = crypto.randomUUID();
    emit({
      type: "approval.request", approvalId, toolName: `execute→${name}`,
      argsSummary: summarizeArgs(name, args), diff: diff || undefined,
      command: name === "shell" ? summarizeArgs(name, args) : undefined,
      reason: perm.reason || "",
    });
    const approved = await waitApproval(approvalId, signal);
    emit({ type: "approval.resolved", approvalId, decision: approved ? "allow" : "deny" });
    if (!approved) return "Người dùng đã từ chối thực thi này trong đoạn code.";
  }
  try {
    if (name === "edit" || name === "write") {
      const before = fs.existsSync(preview.absPath) ? fs.readFileSync(preview.absPath, "utf8") : null;
      const text = toolsMod.executeEdit(preview);
      if (undoSink) undoSink.push({ path: preview.rel, before, after: preview.newContent });
      return text;
    }
    if (name === "patch") {
      const text = toolsMod.executePatch(preview);
      if (undoSink) for (const f of preview.files) undoSink.push({ path: f.rel, before: f.before, after: f.after });
      return text;
    }
    if (name === "websearch") return JSON.stringify(await searchWeb(String(args.query || "")));
    if (name === "webfetch") return JSON.stringify(await fetchWebPage(String(args.url || ""), { format: args.format, timeout: args.timeout }));
    if (name === "shell") return await toolsMod.runCommand(workspaceRoot, args);
    return await toolsMod.executeReadTool(name, args, workspaceRoot, {
      allowExternal: isPathOutsideWorkspace(args?.path || ".", workspaceRoot),
    });
  } catch (e) {
    return `Lỗi: ${e.message}`;
  }
}

function runExecuteCode({ code, timeout, emit, signal, profile, permissionMode, workspaceRoot, undoSink, teamCall }) {
  const timeoutMs = Math.min(300000, Math.max(1000, Math.floor(Number(timeout) || 120000)));
  return new Promise((resolve) => {
    const child = spawnChild(process.execPath, ["--max-old-space-size=128", "--disable-proto=delete", EXECUTE_RUNNER_PATH], {
      env: { PATH: process.env.PATH || "", NODE_NO_WARNINGS: "1" },
      stdio: ["pipe", "pipe", "pipe"],
    });
    let settled = false;
    const finish = (text, isError) => {
      if (settled) return;
      settled = true;
      try { child.kill("SIGKILL"); } catch {}
      resolve({ text, isError: !!isError });
    };
    const timer = setTimeout(() => finish("Đoạn code chạy quá thời gian cho phép và đã bị dừng.", true), timeoutMs);
    timer.unref?.();
    const done = (v, isError) => { clearTimeout(timer); finish(v, isError); };
    child.on("error", (e) => done(`Lỗi khởi chạy execute: ${e.message}`, true));
    child.on("exit", (c) => { if (!settled) done(`Tiến trình execute kết thúc sớm (mã ${c}).`, true); });
    const rl = readlineMod.createInterface({ input: child.stdout, terminal: false });
    rl.on("line", async (line) => {
      let msg;
      try { msg = JSON.parse(line); } catch { return; }
      if (msg.type === "call") {
        const text = await executeBridgeCall(String(msg.name || ""), msg.args || {}, { emit, signal, profile, permissionMode, workspaceRoot, undoSink, teamCall }).catch((e) => `Lỗi: ${e.message}`);
        try { child.stdin.write(JSON.stringify({ type: "result", id: msg.id, text }) + "\n"); } catch {}
      } else if (msg.type === "done") {
        const logs = Array.isArray(msg.logs) && msg.logs.length ? `\nconsole.log:\n${msg.logs.join("\n")}` : "";
        done(`Kết quả: ${msg.result === null || msg.result === undefined ? "(không có giá trị trả về)" : msg.result}${logs}`.slice(0, 16000), false);
      } else if (msg.type === "error") {
        const logs = Array.isArray(msg.logs) && msg.logs.length ? `\nconsole.log:\n${msg.logs.join("\n")}` : "";
        done(`Đoạn code báo lỗi: ${msg.message}${logs}`.slice(0, 16000), true);
      }
    });
    child.stdin.write(JSON.stringify({ type: "init", code: String(code || "") }) + "\n");
    if (signal) {
      const onAbort = () => done("Đã dừng theo yêu cầu của người dùng.", true);
      if (signal.aborted) onAbort();
      else signal.addEventListener("abort", onAbort, { once: true });
    }
  });
}

export { executeBridgeCall, runExecuteCode };
