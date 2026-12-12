import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { grepTool } from "../../coding-agent/src/agent/tools.js";

function tmpRoot(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "cb-grepc-")));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.writeFileSync(path.join(root, "note.txt"), "Hello World\nhello world\nHELLO WORLD\n");
  return root;
}

test("grep is case-insensitive by default", (t) => {
  const root = tmpRoot(t);
  const out = grepTool(root, { pattern: "HELLO" }).split("\n");
  assert.equal(out.length, 3);
  assert.match(out[0], /note\.txt:1:/);
});

test("caseSensitive:true only matches the exact case", (t) => {
  const root = tmpRoot(t);
  assert.deepEqual(grepTool(root, { pattern: "HELLO", caseSensitive: true }).split("\n"), ["note.txt:3: HELLO WORLD"]);
  assert.deepEqual(grepTool(root, { pattern: "hello", caseSensitive: true }).split("\n"), ["note.txt:2: hello world"]);
});

test("caseSensitive accepts the string 'true'", (t) => {
  const root = tmpRoot(t);
  assert.equal(grepTool(root, { pattern: "Hello", caseSensitive: "true" }).split("\n").length, 1);
});
