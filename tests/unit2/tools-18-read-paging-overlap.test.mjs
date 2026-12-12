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


test("read paging offset/limit overlaps correctly across pages", async (t) => {
  const root = tmpRoot(t); seed(root);
  const p1 = await readTool(root, { path: "src/a.js", offset: 2, limit: 2 });
  assert.match(p1, /dòng 2-3\/7/);
  assert.match(p1, /\n2: line2/);
  assert.match(p1, /\n3: line3/);
  const p2 = await readTool(root, { path: "src/a.js", offset: 3, limit: 2 });
  assert.match(p2, /\n3: line3/);
  assert.match(p2, /\n4: line4/);
  assert.ok(!p2.includes("2: line2"), p2);
  const p3 = await readTool(root, { path: "src/a.js", offset: 6, limit: 2000 });
  assert.match(p3, /\n6: line6/);
});
