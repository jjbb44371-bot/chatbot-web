import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { globTool } from "../../coding-agent/src/agent/tools.js";

function tmpRoot(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "cb-glob-")));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}
function seed(root) {
  fs.mkdirSync(path.join(root, "src/sub"), { recursive: true });
  fs.mkdirSync(path.join(root, "node_modules/pkg"), { recursive: true });
  fs.writeFileSync(path.join(root, "src/a.js"), "a");
  fs.writeFileSync(path.join(root, "src/sub/b.js"), "b");
  fs.writeFileSync(path.join(root, "src/c.txt"), "c");
  fs.writeFileSync(path.join(root, "top.js"), "t");
  fs.writeFileSync(path.join(root, "node_modules/pkg/dep.js"), "dep");
}

test("glob **/*.js finds js files at every depth, respecting the pattern", (t) => {
  const root = tmpRoot(t); seed(root);
  const out = globTool(root, { pattern: "**/*.js" }).split("\n").sort();
  assert.deepEqual(out, ["src/a.js", "src/sub/b.js", "top.js"]);
});

test("glob *.txt matches via basename too, and no-match returns the Vietnamese notice", (t) => {
  const root = tmpRoot(t); seed(root);
  assert.match(globTool(root, { pattern: "*.txt" }), /src\/c\.txt/);
  assert.equal(globTool(root, { pattern: "*.md" }), "Không tìm thấy file nào khớp mẫu.");
});

test("glob skips node_modules even with a broad pattern; empty pattern throws", (t) => {
  const root = tmpRoot(t); seed(root);
  const out = globTool(root, { pattern: "**/*.js" });
  assert.ok(!out.includes("node_modules"), out);
  assert.throws(() => globTool(root, { pattern: "" }), /Thiếu pattern/);
});
