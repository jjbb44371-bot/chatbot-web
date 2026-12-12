import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { runCommand } from "../../coding-agent/src/agent/tools.js";

function tmpRoot(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "cb-runx-")));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}

test("runCommand reports exit code 0 and captures stdout", async (t) => {
  const root = tmpRoot(t);
  const out = await runCommand(root, { command: "node -e \"console.log('ok-out')\"", pty: false });
  assert.match(out, /exit code: 0/);
  assert.match(out, /ok-out/);
});

test("runCommand reports a non-zero exit code faithfully", async (t) => {
  const root = tmpRoot(t);
  const out = await runCommand(root, { command: "node -e \"process.exit(3)\"", pty: false });
  assert.match(out, /exit code: 3/);
});

test("runCommand runs inside the workspace workdir (relative writes land there)", async (t) => {
  const root = tmpRoot(t);
  fs.mkdirSync(path.join(root, "sub"));
  const out = await runCommand(root, {
    command: "node",
    args: ["-e", "require('fs').writeFileSync('marker.txt','here')"],
    workdir: "sub",
    pty: false,
  });
  assert.match(out, /exit code: 0/);
  assert.equal(fs.readFileSync(path.join(root, "sub/marker.txt"), "utf8"), "here");
});

test("runCommand refuses a workdir outside the workspace without running", async (t) => {
  const root = tmpRoot(t);
  const out = await runCommand(root, { command: "node -e \"console.log(1)\"", workdir: "../", pty: false });
  assert.match(out, /^Lỗi:/);
  assert.match(out, /ngoài workspace/);
  assert.ok(!/exit code/.test(out), out);
});

test("runCommand with no command reports the missing-command error", async (t) => {
  const root = tmpRoot(t);
  const out = await runCommand(root, { command: "", pty: false });
  assert.match(out, /thiếu lệnh/);
});
