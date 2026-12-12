import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { globTool, globToRegExp } from "../../coding-agent/src/agent/tools.js";

function tmpRoot(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "cb-charclass-")));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}

test("character class [tj]s matches .ts and .js but not .rs", (t) => {
  const root = tmpRoot(t);
  for (const f of ["a.ts", "b.js", "c.rs", "d.xs"]) fs.writeFileSync(path.join(root, f), "x");
  const out = globTool(root, { pattern: "*.[tj]s" }).split("\n").sort();
  assert.deepEqual(out, ["a.ts", "b.js"]);
  assert.equal(globToRegExp("*.[tj]s").test("e.ts"), true);
  assert.equal(globToRegExp("*.[tj]s").test("e.rs"), false);
});

test("? matches exactly one character", (t) => {
  const root = tmpRoot(t);
  for (const f of ["file1.txt", "file12.txt", "file.txt", "afile1.txt"]) fs.writeFileSync(path.join(root, f), "x");
  const out = globTool(root, { pattern: "file?.txt" }).split("\n");
  assert.deepEqual(out, ["file1.txt"]);
});
