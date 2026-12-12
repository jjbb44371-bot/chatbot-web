import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { readTool } from "../../coding-agent/src/agent/tools.js";

function tmpRoot(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "cb-readp-")));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.writeFileSync(path.join(root, "lines.txt"), "l1\nl2\nl3\nl4\nl5");
  return root;
}

test("readTool defaults to the whole file with a line-range header", async (t) => {
  const root = tmpRoot(t);
  const out = await readTool(root, { path: "lines.txt" });
  assert.match(out, /lines\.txt \(dòng 1-5\/5\)/);
  assert.match(out, /^1: l1$/m);
  assert.match(out, /^5: l5$/m);
});

test("readTool offset/limit slices the requested window and numbers lines absolutely", async (t) => {
  const root = tmpRoot(t);
  const out = await readTool(root, { path: "lines.txt", offset: 2, limit: 2 });
  assert.match(out, /\(dòng 2-3\/5\)/);
  assert.match(out, /^2: l2$/m);
  assert.match(out, /^3: l3$/m);
  assert.ok(!/^1: l1$/m.test(out));
  assert.ok(!/^4: l4$/m.test(out));
});

test("readTool offset past the middle clamps to the file end", async (t) => {
  const root = tmpRoot(t);
  const out = await readTool(root, { path: "lines.txt", offset: 4, limit: 2000 });
  assert.match(out, /\(dòng 4-5\/5\)/);
  assert.match(out, /^5: l5$/m);
});
