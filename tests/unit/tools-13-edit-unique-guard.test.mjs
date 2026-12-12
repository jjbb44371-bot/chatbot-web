import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { previewEdit } from "../../coding-agent/src/agent/tools.js";

function tmpRoot(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "cb-editg-")));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.writeFileSync(path.join(root, "dup.txt"), "same\nsame\nother");
  return root;
}

test("edit guard: oldText occurring twice without replaceAll throws and names the count", (t) => {
  const root = tmpRoot(t);
  assert.throws(
    () => previewEdit(root, "edit", { path: "dup.txt", oldText: "same", newText: "SAME" }),
    /xuất hiện 2 lần/,
  );
});

test("edit guard: oldText not found throws; empty oldText throws; missing file throws", (t) => {
  const root = tmpRoot(t);
  assert.throws(() => previewEdit(root, "edit", { path: "dup.txt", oldText: "absent", newText: "x" }), /không tìm thấy/);
  assert.throws(() => previewEdit(root, "edit", { path: "dup.txt", oldText: "", newText: "x" }), /Thiếu oldText/);
  assert.throws(() => previewEdit(root, "edit", { path: "ghost.txt", oldText: "x", newText: "y" }), /không tồn tại/);
});
