import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { grepTool } from "../../coding-agent/src/agent/tools.js";

function tmpRoot(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "cb-grepi-")));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.writeFileSync(path.join(root, "a.js"), "needle in js\nneedle again js\n");
  fs.writeFileSync(path.join(root, "b.txt"), "needle in txt\n");
  fs.writeFileSync(path.join(root, "c.md"), "needle in md\n");
  return root;
}

test("grep include restricts which files are searched", (t) => {
  const root = tmpRoot(t);
  const txtOnly = grepTool(root, { pattern: "needle", include: "*.txt" });
  assert.match(txtOnly, /b\.txt:1:/);
  assert.ok(!txtOnly.includes("a.js") && !txtOnly.includes("c.md"), txtOnly);
  const jsOnly = grepTool(root, { pattern: "needle", include: "*.js" }).split("\n");
  assert.equal(jsOnly.length, 2);
  assert.ok(jsOnly.every((l) => l.startsWith("a.js:")), jsOnly.join(" | "));
});

test("grep limit caps total results", (t) => {
  const root = tmpRoot(t);
  const limited = grepTool(root, { pattern: "needle", limit: 2 }).split("\n");
  assert.equal(limited.length, 2);
});

test("grep with no match returns the notice; missing pattern throws; invalid regex throws", (t) => {
  const root = tmpRoot(t);
  assert.equal(grepTool(root, { pattern: "absent-word" }), "Không tìm thấy kết quả phù hợp.");
  assert.throws(() => grepTool(root, {}), /Thiếu pattern/);
  assert.throws(() => grepTool(root, { pattern: "([invalid" }), /Regex không hợp lệ/);
});
