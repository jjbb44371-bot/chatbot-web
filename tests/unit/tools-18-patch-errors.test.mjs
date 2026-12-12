import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { previewPatch } from "../../coding-agent/src/agent/tools.js";

function tmpRoot(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "cb-patcherr-")));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.writeFileSync(path.join(root, "f.txt"), "one\ntwo\nthree");
  return root;
}

test("patch update whose context block is absent throws a mismatch error", (t) => {
  const root = tmpRoot(t);
  const bad = "*** Begin Patch\n*** Update File: f.txt\n@@\n one\n-NOT-THERE\n+new\n three\n*** End Patch";
  assert.throws(() => previewPatch(root, bad), /Không khớp/);
});

test("patch update whose block matches in two places throws (ambiguous)", (t) => {
  const root = tmpRoot(t);
  fs.writeFileSync(path.join(root, "f.txt"), "dup\ndup\ndup");
  const ambiguous = "*** Begin Patch\n*** Update File: f.txt\n@@\n dup\n*** End Patch";
  // a context-only hunk for a repeated non-empty line is ambiguous
  assert.throws(() => previewPatch(root, ambiguous), /nhiều vị trí/);
});

test("empty/malformed patch and update/delete of missing files throw", (t) => {
  const root = tmpRoot(t);
  assert.throws(() => previewPatch(root, ""), /Patch rỗng/);
  assert.throws(() => previewPatch(root, "no headers here"), /Patch rỗng/);
  assert.throws(
    () => previewPatch(root, "*** Begin Patch\n*** Update File: ghost.txt\n@@\n-a\n+b\n*** End Patch"),
    /không tồn tại/,
  );
  assert.throws(
    () => previewPatch(root, "*** Begin Patch\n*** Delete File: ghost.txt\n*** End Patch"),
    /không tồn tại/,
  );
});
