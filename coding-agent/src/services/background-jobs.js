"use strict";
/* ===== Tiến trình shell chạy nền cho coding agent =====
   Lệnh nền trả jobId ngay; tiến trình chạy tiếp trong cùng tiến trình máy chủ,
   output gom ở đuôi có giới hạn. Mỗi job gắn với tài khoản sở hữu để giao diện
   chỉ theo dõi/ngắt được job của chính mình. */
import path from "node:path";
import crypto from "node:crypto";
import { resolveInWorkspace, stripAnsi, usePtyFor, spawnManaged } from "../agent/tools.js";
import { stmtUpsertJob, stmtGetJobRow, stmtMarkJobsInterrupted, stmtPruneOldJobs } from "../db.js";

const jobs = new Map();
const MAX_JOBS = 50;
const OUTPUT_CAP = 64000;

/* Ghi trạng thái job xuống coding.db: tiến trình con không sống lại sau
   khi máy chủ khởi động lại, nhưng bản ghi (lệnh, output đã gom, trạng
   thái) vẫn tra cứu được — job đang chạy dở được đánh dấu "interrupted"
   lúc khởi động (recoverInterruptedJobs) thay vì biến mất không dấu. */
function persistJob(job, force = false) {
  try {
    const now = Date.now();
    if (!force && job._lastPersist && now - job._lastPersist < 2000) return;
    job._lastPersist = now;
    stmtUpsertJob.run(
      job.id, job.userId, job.commandLine, job.workspaceRoot || "", job.status,
      String(job.output || "").slice(-OUTPUT_CAP), job.exitCode ?? null,
      job.startedAt, job.endedAt ?? null,
    );
  } catch {}
}

/* Gọi một lần lúc máy chủ khởi động: job còn "running" trong DB thuộc về
   tiến trình cũ đã chết -> chuyển thành interrupted. */
function recoverInterruptedJobs() {
  try {
    stmtMarkJobsInterrupted.run(Date.now());
    stmtPruneOldJobs.run(Date.now() - 7 * 24 * 3600 * 1000);
  } catch {}
}

function tokenizeCommand(raw) {
  const argv = [];
  const tokenRe = /"([^"]*)"|'([^']*)'|(\S+)/g;
  let m;
  while ((m = tokenRe.exec(String(raw || "")))) argv.push(m[1] ?? m[2] ?? m[3]);
  return argv;
}

function pruneJobs() {
  if (jobs.size <= MAX_JOBS) return;
  const finished = [...jobs.values()]
    .filter((j) => j.status !== "running")
    .sort((a, b) => (a.endedAt || 0) - (b.endedAt || 0));
  while (jobs.size > MAX_JOBS && finished.length) {
    const old = finished.shift();
    jobs.delete(old.id);
  }
}

function startJob({ userId, workspaceRoot, command, args, workdir, timeout, pty }) {
  let cwd = workspaceRoot;
  try { cwd = resolveInWorkspace(workspaceRoot, workdir || ".").abs; }
  catch (e) { throw new Error(e.message); }
  let argv;
  if (Array.isArray(args) && args.length) argv = [String(command), ...args.map(String)];
  else argv = tokenizeCommand(command);
  if (!argv.length) throw new Error("Thiếu lệnh để chạy nền.");
  const [program, ...rest] = argv;
  const timeoutMs = Math.min(600000, Math.max(1000, Math.floor(Number(timeout) || 120000)));
  const id = "job_" + crypto.randomUUID().slice(0, 8);
  const job = {
    id,
    userId: Number(userId || 0),
    workspaceRoot,
    commandLine: argv.join(" "),
    status: "running",
    output: "",
    exitCode: null,
    startedAt: Date.now(),
    endedAt: null,
    child: null,
  };
  jobs.set(id, job);
  pruneJobs();
  persistJob(job, true);
  const usePty = usePtyFor({ pty });
  const env = { PATH: process.env.PATH || "", NODE_NO_WARNINGS: "1" };
  if (usePty) env.TERM = "xterm-256color";
  const append = (d) => {
    job.output = (job.output + (usePty ? stripAnsi(d) : d)).slice(-OUTPUT_CAP);
    /* Ghi theo dòng: lệnh chỉ in một dòng rồi treo mà máy chủ chết giữa
       chừng vẫn còn output đã lưu; dữ liệu không kết thúc dòng thì ghi
       giãn nhịp như cũ để khỏi ghi DB liên tục. */
    if (String(d).includes("\n")) persistJob(job, true);
    else persistJob(job);
  };
  let proc;
  try {
    proc = spawnManaged({ argv, cwd, env, timeoutMs, usePty, onData: append });
  } catch (e) {
    job.status = "failed";
    job.output = `Lỗi chạy lệnh: ${e.message}`;
    job.endedAt = Date.now();
    persistJob(job, true);
    return publicJob(job);
  }
  job.child = proc;
  proc.done.then(({ code, signal }) => {
    if (job.status === "killed") { job.endedAt = job.endedAt || Date.now(); job.child = null; persistJob(job, true); return; }
    job.status = code === 0 ? "completed" : "failed";
    job.exitCode = code;
    if (signal && job.status === "failed" && !job.output.includes("signal")) {
      job.output = (job.output + `\n(kết thúc bởi signal ${signal})`).slice(-OUTPUT_CAP);
    }
    job.endedAt = Date.now();
    job.child = null;
    persistJob(job, true);
  });
  return publicJob(job);
}

function publicJob(job) {
  if (!job) return null;
  return {
    id: job.id,
    commandLine: job.commandLine,
    status: job.status,
    exitCode: job.exitCode,
    output: job.output.slice(-8000),
    startedAt: job.startedAt,
    endedAt: job.endedAt,
  };
}

function getJob(id, userId) {
  const job = jobs.get(String(id || ""));
  if (job) {
    if (userId != null && job.userId !== Number(userId)) return null;
    return job;
  }
  /* Job của tiến trình máy chủ trước đã chết: tra bản ghi đã lưu, lệnh
     chưa chạy xong được báo interrupted thay vì "không tìm thấy". */
  try {
    const row = stmtGetJobRow.get(String(id || ""));
    if (!row) return null;
    if (userId != null && row.user_id !== Number(userId)) return null;
    return {
      id: row.id,
      userId: row.user_id,
      workspaceRoot: row.workspace || "",
      commandLine: row.command_line || "",
      status: row.status === "running" ? "interrupted" : row.status,
      output: row.output || "",
      exitCode: row.exit_code ?? null,
      startedAt: row.started_at,
      endedAt: row.ended_at ?? null,
      child: null,
    };
  } catch { return null; }
}

function killJob(id, userId) {
  const job = getJob(id, userId);
  if (!job) return null;
  if (job.status !== "running" || !job.child) return publicJob(job);
  job.status = "killed";
  job.endedAt = Date.now();
  persistJob(job, true);
  try { job.child.kill("SIGTERM"); } catch {}
  const killer = setTimeout(() => { try { job.child?.kill("SIGKILL"); } catch {} }, 3000);
  killer.unref?.();
  return publicJob(job);
}

function writeJobInput(id, userId, data) {
  const job = getJob(id, userId);
  if (!job) return null;
  if (job.status !== "running" || !job.child) return publicJob(job);
  try { job.child.write(String(data ?? "")); } catch {}
  return publicJob(job);
}

export { startJob, getJob, killJob, writeJobInput, publicJob, tokenizeCommand, recoverInterruptedJobs };
