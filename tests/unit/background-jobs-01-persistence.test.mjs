import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import * as jobsSvc from "../../coding-agent/src/services/background-jobs.js";
import { db, stmtUpsertJob, stmtGetJobRow } from "../../coding-agent/src/db.js";

const ws = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "cb-job-")));
after(() => {
  try { db.prepare("DELETE FROM background_jobs WHERE user_id = 0").run(); } catch {}
  try { fs.rmSync(ws, { recursive: true, force: true }); } catch {}
});

test("background job được lưu xuống DB và tra cứu được sau khi mất khỏi bộ nhớ", async () => {
  const started = jobsSvc.startJob({
    userId: 0, workspaceRoot: ws, command: "node", args: ["-e", "console.log('job-ok')"],
  });
  assert.ok(started.id, JSON.stringify(started));
  let job = null;
  for (let i = 0; i < 100; i++) {
    job = jobsSvc.getJob(started.id, 0);
    if (job && job.status !== "running") break;
    await new Promise((r) => setTimeout(r, 200));
  }
  assert.equal(job.status, "completed", JSON.stringify(job));
  assert.match(job.output, /job-ok/);
  const row = stmtGetJobRow.get(started.id);
  assert.ok(row, "bản ghi job phải có trong coding.db");
  assert.equal(row.status, "completed");
  assert.match(row.output, /job-ok/);
});

test("job còn running trong DB khi máy chủ khởi động lại thành interrupted", () => {
  const id = "job_testinterrupt1";
  stmtUpsertJob.run(id, 0, "sleep 999", ws, "running", "output dở dang", null, Date.now() - 60000, null);
  jobsSvc.recoverInterruptedJobs();
  const job = jobsSvc.getJob(id, 0);
  assert.ok(job, "job đã lưu phải tra cứu được dù không còn trong bộ nhớ");
  assert.equal(job.status, "interrupted");
  assert.equal(job.commandLine, "sleep 999");
  assert.equal(jobsSvc.getJob(id, 12345), null, "user khác không xem được job này");
});
