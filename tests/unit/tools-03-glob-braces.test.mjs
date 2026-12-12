import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { globTool } from "../../coding-agent/src/agent/tools.js";

function tmpRoot(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "cb-braces-")));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}

test("glob braces {ts,js} match either extension, not others", (t) => {
  const root = tmpRoot(t);
  fs.writeFileSync(path.join(root, "a.ts"), "a");
  fs.writeFileSync(path.join(root, "b.js"), "b");
  fs.writeFileSync(path.join(root, "c.rs"), "c");
  fs.writeFileSync(path.join(root, "d.mjs"), "d");
  const out = globTool(root, { pattern: "*.{ts,js}" }).split("\n").sort();
  assert.deepEqual(out, ["a.ts", "b.js"]);
});

test("glob braces with ** reach nested files", (t) => {
  const root = tmpRoot(t);
  fs.mkdirSync(path.join(root, "deep"), { recursive: true });
  fs.writeFileSync(path.join(root, "deep/x.ts"), "x");
  fs.writeFileSync(path.join(root, "deep/y.css"), "y");
  const out = globTool(root, { pattern: "**/*.{ts,js}" });
  assert.match(out, /deep\/x\.ts/);
  assert.ok(!out.includes("y.css"));
});
