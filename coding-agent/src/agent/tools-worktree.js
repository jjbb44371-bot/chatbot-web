"use strict";
import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { resolveInWorkspace } from "./tools-core.js";
/* ===== git worktree trong workspace ===== */
export function runGit(cwd, gitArgs) {
  return new Promise((resolve) => {
    execFile("git", gitArgs, { cwd, env: { PATH: process.env.PATH || "" }, timeout: 120000, maxBuffer: 1024 * 1024 },
      (err, stdout, stderr) => {
        if (err) resolve({ ok: false, output: String(stderr || stdout || err.message).slice(-4000) });
        else resolve({ ok: true, output: String(stdout || "").slice(-8000) });
      });
  });
}
export function findGitRepoRoot(rootReal) {
  let cur = rootReal;
  while (true) {
    if (fs.existsSync(path.join(cur, ".git"))) return cur;
    const parent = path.dirname(cur);
    if (parent === cur) return null;
    cur = parent;
  }
}
export function validateWorktreeName(name) {
  const n = String(name || "").trim();
  if (!/^[A-Za-z0-9._-]+$/.test(n) || n.includes("..") || n === "." || n === "..")
    throw new Error("Tên worktree không hợp lệ (chỉ gồm chữ, số, dấu . _ -)");
  return n;
}
export async function worktreeCreate(rootReal, args) {
  const name = validateWorktreeName(args?.name);
  const repo = findGitRepoRoot(rootReal);
  if (!repo) throw new Error("Workspace không nằm trong một git repo nên không tạo được worktree");
  const { abs } = resolveInWorkspace(rootReal, `.worktrees/${name}`);
  if (fs.existsSync(abs)) throw new Error(`Worktree đã tồn tại: ${name}`);
  fs.mkdirSync(path.join(rootReal, ".worktrees"), { recursive: true });
  const r = await runGit(repo, ["worktree", "add", abs, "HEAD"]);
  if (!r.ok) throw new Error(`Tạo worktree thất bại: ${r.output.trim().slice(0, 300)}`);
  return `Đã tạo worktree "${name}" tại .worktrees/${name}.`;
}
export async function worktreeList(rootReal) {
  const repo = findGitRepoRoot(rootReal);
  if (!repo) throw new Error("Workspace không nằm trong một git repo");
  const r = await runGit(repo, ["worktree", "list", "--porcelain"]);
  if (!r.ok) throw new Error(`Liệt kê worktree thất bại: ${r.output.trim().slice(0, 300)}`);
  const blocks = r.output.split(/\n\n+/).map((b) => b.trim()).filter(Boolean);
  if (!blocks.length) return "Chưa có worktree nào.";
  return blocks.map((b) => {
    const lines = b.split("\n");
    const wtLine = lines.find((l) => l.startsWith("worktree "))?.slice(9) || "";
    const head = lines.find((l) => l.startsWith("HEAD "))?.slice(5) || "";
    const branch = lines.find((l) => l.startsWith("branch "))?.slice(7) || "";
    let rel = wtLine;
    try { rel = path.relative(rootReal, wtLine) || wtLine; } catch {}
    return `- ${rel}${branch ? ` (${branch})` : ""}${head ? ` @ ${head.slice(0, 12)}` : ""}`;
  }).join("\n");
}
export async function worktreeRemove(rootReal, args) {
  const name = validateWorktreeName(args?.name);
  const repo = findGitRepoRoot(rootReal);
  if (!repo) throw new Error("Workspace không nằm trong một git repo");
  const { abs } = resolveInWorkspace(rootReal, `.worktrees/${name}`);
  if (!fs.existsSync(abs)) throw new Error(`Không tìm thấy worktree: ${name}`);
  const gitArgs = ["worktree", "remove"];
  if (args?.force === true || args?.force === "true") gitArgs.push("--force");
  const r = await runGit(repo, [...gitArgs, abs]);
  if (!r.ok) throw new Error(`Xoá worktree thất bại (có thay đổi chưa commit thì cần duyệt xoá bắt buộc): ${r.output.trim().slice(0, 300)}`);
  return `Đã xoá worktree "${name}".`;
}
