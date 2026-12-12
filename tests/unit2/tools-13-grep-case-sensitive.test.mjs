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


test("grep caseSensitive=true excludes different-case matches", (t) => {
  const root = tmpRoot(t); seed(root);
  const out = grepTool(root, { pattern: "hello", caseSensitive: true });
  assert.ok(!out.includes("a.js"), out);
  assert.match(out, /b\.ts:1: hello/);
  assert.match(out, /d\.js:1: hello sub/);
  const up = grepTool(root, { pattern: "HELLO", caseSensitive: true });
  assert.match(up, /a\.js:1: HELLO/);
  assert.ok(!up.includes("b.ts"), up);
});
