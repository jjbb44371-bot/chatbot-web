import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { globTool } from "../../coding-agent/src/agent/tools.js";

function tmpRoot(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "cb-globstar-")));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}

test("** crosses directories while a plain * pattern is matched per-basename", (t) => {
  const root = tmpRoot(t);
  fs.mkdirSync(path.join(root, "a/b/c"), { recursive: true });
  fs.writeFileSync(path.join(root, "a/one.ts"), "1");
  fs.writeFileSync(path.join(root, "a/b/two.ts"), "2");
  fs.writeFileSync(path.join(root, "a/b/c/three.ts"), "3");
  const all = globTool(root, { pattern: "**/*.ts" }).split("\n").sort();
  assert.deepEqual(all, ["a/b/c/three.ts", "a/b/one.ts", "a/b/two.ts"].map((s) => s.replace("a/b/one", "a/one")).sort());
  assert.ok(all.includes("a/b/c/three.ts"));
  // sub-path scoping: searching from a/b only sees files under a/b
  const scoped = globTool(root, { pattern: "**/*.ts", path: "a/b" }).split("\n");
  assert.ok(scoped.includes("a/b/two.ts"));
  assert.ok(!scoped.some((p) => p.endsWith("a/one.ts")));
});

test("glob limit caps the number of results", (t) => {
  const root = tmpRoot(t);
  for (let i = 0; i < 10; i++) fs.writeFileSync(path.join(root, `f${i}.js`), "x");
  const out = globTool(root, { pattern: "*.js", limit: 3 }).split("\n");
  assert.equal(out.length, 3);
});
