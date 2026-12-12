import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { globTool, grepTool, readTool } from "../../coding-agent/src/agent/tools.js";

function tmpRoot(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "cb-u2-tools-")));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}
function seed(root) {
  const files = {
    "src/a.js": "HELLO a+b [x]\nline2\nline3\nline4\nline5\nline6\n",
    "src/b.ts": "hello ts\nsecond\n",
    "src/c.txt": "hello txt\n",
    "src/ab.js": "ab js\n",
    "src/sub/d.js": "hello sub\n",
    "top.js": "top\n",
    ".hidden.js": "hidden\n",
  };
  for (const [rel, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), content);
  }
}
const lines = (s) => s.split("\n").filter(Boolean).sort();


test("glob [set] character class", (t) => {
  const root = tmpRoot(t); seed(root);
  assert.deepEqual(lines(globTool(root, { pattern: "src/[ab].js" })), ["src/a.js"]);
  assert.deepEqual(lines(globTool(root, { pattern: "src/[ab]*.js" })), ["src/a.js", "src/ab.js"]);
  // [a-c] is a single character, then a literal dot: a.js/b.ts/c.txt only (ab.js has 'b' next)
  assert.deepEqual(lines(globTool(root, { pattern: "src/[a-c].*" })), ["src/a.js", "src/b.ts", "src/c.txt"]);
  assert.deepEqual(lines(globTool(root, { pattern: "src/[a-c]*" })), ["src/a.js", "src/ab.js", "src/b.ts", "src/c.txt"]);
});
