import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { previewEdit, executeEdit } from "../../coding-agent/src/agent/tools.js";

function tmpRoot(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "cb-edit-")));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.writeFileSync(path.join(root, "note.txt"), "alpha\nbeta\ngamma");
  return root;
}

test("edit: a unique oldText previews a unified diff and executes to the new content", (t) => {
  const root = tmpRoot(t);
  const preview = previewEdit(root, "edit", { path: "note.txt", oldText: "beta", newText: "BETA" });
  assert.equal(preview.newContent, "alpha\nBETA\ngamma");
  assert.match(preview.diff, /@@/);
  assert.match(preview.diff, /^-beta$/m);
  assert.match(preview.diff, /^\+BETA$/m);
  // preview alone must not modify the file
  assert.equal(fs.readFileSync(path.join(root, "note.txt"), "utf8"), "alpha\nbeta\ngamma");
  const msg = executeEdit(preview);
  assert.match(msg, /Đã ghi note\.txt/);
  assert.equal(fs.readFileSync(path.join(root, "note.txt"), "utf8"), "alpha\nBETA\ngamma");
});
