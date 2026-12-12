import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parsePatch, previewPatch, executePatch } from "../../coding-agent/src/agent/tools.js";

function tmpRoot(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "cb-patchud-")));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.writeFileSync(path.join(root, "keep.txt"), "alpha\nbeta\ngamma");
  fs.writeFileSync(path.join(root, "gone.txt"), "bye");
  return root;
}

const PATCH = [
  "*** Begin Patch",
  "*** Update File: keep.txt",
  "@@",
  " alpha",
  "-beta",
  "+BETA",
  " gamma",
  "*** Delete File: gone.txt",
  "*** End Patch",
].join("\n");

test("parsePatch reads Update (context/-/+) and Delete entries", () => {
  const entries = parsePatch(PATCH);
  assert.deepEqual(entries.map((e) => e.kind), ["update", "delete"]);
  assert.deepEqual(entries[0].lines, [
    { type: " ", text: "alpha" },
    { type: "-", text: "beta" },
    { type: "+", text: "BETA" },
    { type: " ", text: "gamma" },
  ]);
  assert.deepEqual(entries[1].lines, []);
});

test("patch Update+Delete executes both: file rewritten, target removed", (t) => {
  const root = tmpRoot(t);
  const preview = previewPatch(root, PATCH);
  assert.equal(preview.files[0].after, "alpha\nBETA\ngamma");
  assert.match(preview.diff, /^-beta$/m);
  assert.match(preview.diff, /^\+BETA$/m);
  const msg = executePatch(preview);
  assert.match(msg, /Đã ghi keep\.txt/);
  assert.match(msg, /Đã xoá gone\.txt/);
  assert.equal(fs.readFileSync(path.join(root, "keep.txt"), "utf8"), "alpha\nBETA\ngamma");
  assert.ok(!fs.existsSync(path.join(root, "gone.txt")));
});
