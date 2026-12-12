import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parsePatch, previewPatch, executePatch } from "../../coding-agent/src/agent/tools.js";

function tmpRoot(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "cb-patchadd-")));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}

const ADD_PATCH = "*** Begin Patch\n*** Add File: made.txt\n+first line\n+second line\n*** End Patch";

test("parsePatch reads an Add entry with + lines", () => {
  const entries = parsePatch(ADD_PATCH);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].kind, "add");
  assert.equal(entries[0].path, "made.txt");
  assert.deepEqual(entries[0].lines, [
    { type: "+", text: "first line" },
    { type: "+", text: "second line" },
  ]);
});

test("patch Add: preview then execute creates the file with a trailing newline", (t) => {
  const root = tmpRoot(t);
  const preview = previewPatch(root, ADD_PATCH);
  assert.equal(preview.files[0].kind, "add");
  assert.equal(preview.files[0].after, "first line\nsecond line\n");
  assert.match(preview.diff, /^\+first line$/m);
  assert.ok(!fs.existsSync(path.join(root, "made.txt")), "preview must not write");
  const msg = executePatch(preview);
  assert.match(msg, /Đã ghi made\.txt/);
  assert.equal(fs.readFileSync(path.join(root, "made.txt"), "utf8"), "first line\nsecond line\n");
});

test("patch Add refuses to overwrite an existing file", (t) => {
  const root = tmpRoot(t);
  fs.writeFileSync(path.join(root, "made.txt"), "already here");
  assert.throws(() => previewPatch(root, ADD_PATCH), /đã tồn tại/);
});
