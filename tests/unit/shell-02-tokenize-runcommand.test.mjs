import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { runCommand, stripAnsi, usePtyFor } from "../../coding-agent/src/agent/tools.js";

function tmpRoot(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "cb-run-")));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}

test("runCommand tokenizes a quoted command string (double quotes group words)", async (t) => {
  const root = tmpRoot(t);
  const out = await runCommand(root, { command: 'node -e "console.log(40 + 2)"', pty: false });
  assert.match(out, /exit code: 0/);
  assert.match(out, /^42$/m);
});

test("runCommand tokenizes single-quoted segments as one argument", async (t) => {
  const root = tmpRoot(t);
  const out = await runCommand(root, { command: "node -e 'console.log(process.argv[1])' hello world", pty: false });
  assert.match(out, /exit code: 0/);
  assert.match(out, /hello/);
});

test("runCommand with an args array passes each element verbatim", async (t) => {
  const root = tmpRoot(t);
  const out = await runCommand(root, { command: "node", args: ["-e", "console.log('a b c')"], pty: false });
  assert.match(out, /exit code: 0/);
  assert.match(out, /a b c/);
});

test("stripAnsi removes CSI color sequences and normalizes CRLF", () => {
  assert.equal(stripAnsi("\x1b[31mred\x1b[0m plain"), "red plain");
  assert.equal(stripAnsi("line1\r\nline2\rline3"), "line1\nline2\nline3");
  assert.equal(stripAnsi("no escapes"), "no escapes");
});

test("usePtyFor honors pty:false and the string 'false'", () => {
  assert.equal(usePtyFor({ pty: false }), false);
  assert.equal(usePtyFor({ pty: "false" }), false);
  assert.equal(typeof usePtyFor({}), "boolean");
  assert.equal(typeof usePtyFor({ pty: true }), "boolean");
});
