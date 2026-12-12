import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { previewEdit, executeEdit } from "../../coding-agent/src/agent/tools.js";

function tmpRoot(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "cb-write-")));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}

test("write to a new nested path: preview diff is all additions with @@, execute creates parents", (t) => {
  const root = tmpRoot(t);
  const preview = previewEdit(root, "write", { path: "deep/nested/new.txt", content: "hello\nworld" });
  assert.match(preview.diff, /@@/);
  assert.match(preview.diff, /^\+hello$/m);
  assert.match(preview.diff, /^\+world$/m);
  assert.ok(!fs.existsSync(path.join(root, "deep/nested/new.txt")), "preview must not write");
  executeEdit(preview);
  assert.equal(fs.readFileSync(path.join(root, "deep/nested/new.txt"), "utf8"), "hello\nworld");
});

test("write over an existing file: preview diff shows removed old lines and added new lines", (t) => {
  const root = tmpRoot(t);
  fs.writeFileSync(path.join(root, "old.txt"), "old line\nkeep?");
  const preview = previewEdit(root, "write", { path: "old.txt", content: "fresh line" });
  assert.match(preview.diff, /@@/);
  assert.match(preview.diff, /^-old line$/m);
  assert.match(preview.diff, /^\+fresh line$/m);
  executeEdit(preview);
  assert.equal(fs.readFileSync(path.join(root, "old.txt"), "utf8"), "fresh line");
});
