import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { previewEdit, executeEdit } from "../../coding-agent/src/agent/tools.js";

function tmpRoot(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "cb-editall-")));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.writeFileSync(path.join(root, "dup.txt"), "same\nsame\nother same");
  return root;
}

test("edit replaceAll=true replaces every occurrence in preview and on disk", (t) => {
  const root = tmpRoot(t);
  const preview = previewEdit(root, "edit", { path: "dup.txt", oldText: "same", newText: "SAME", replaceAll: true });
  assert.equal(preview.newContent, "SAME\nSAME\nother SAME");
  executeEdit(preview);
  assert.equal(fs.readFileSync(path.join(root, "dup.txt"), "utf8"), "SAME\nSAME\nother SAME");
});

test("edit replaceAll accepts the string 'true'", (t) => {
  const root = tmpRoot(t);
  const preview = previewEdit(root, "edit", { path: "dup.txt", oldText: "same", newText: "S", replaceAll: "true" });
  assert.equal(preview.newContent, "S\nS\nother S");
});
