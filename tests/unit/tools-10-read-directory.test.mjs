import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { readTool } from "../../coding-agent/src/agent/tools.js";

function tmpRoot(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "cb-readd-")));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}

test("reading a directory lists entries, directories first with trailing slash", async (t) => {
  const root = tmpRoot(t);
  fs.mkdirSync(path.join(root, "zeta-dir"));
  fs.mkdirSync(path.join(root, "alpha-dir"));
  fs.writeFileSync(path.join(root, "b.txt"), "b");
  fs.writeFileSync(path.join(root, "a.txt"), "a");
  const out = await readTool(root, { path: "." });
  const lines = out.split("\n").slice(1);
  assert.deepEqual(lines, ["alpha-dir/", "zeta-dir/", "a.txt", "b.txt"]);
  assert.match(out, /\(\d+ mục\)/);
});

test("directory listing hides skip-dirs (node_modules, .git, dist...)", async (t) => {
  const root = tmpRoot(t);
  for (const d of ["node_modules", ".git", "dist", "build"]) fs.mkdirSync(path.join(root, d));
  fs.writeFileSync(path.join(root, "keep.txt"), "k");
  const out = await readTool(root, { path: "." });
  assert.ok(out.includes("keep.txt"), out);
  for (const hidden of ["node_modules", ".git", "dist", "build"]) assert.ok(!out.includes(hidden), out);
});

test("reading a missing path throws", async (t) => {
  const root = tmpRoot(t);
  await assert.rejects(() => readTool(root, { path: "nope.txt" }));
});
