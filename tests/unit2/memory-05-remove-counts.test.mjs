import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { memoryPaths, readMemory, applyMemoryAction, formatMemoryForDisplay, CAP_CHARS } from "../../coding-agent/src/services/memory.js";
function tmpBase(t) {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "cb-u2-mem-")));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  return base;
}

test("memory remove deletes every line containing the needle and reports the count", (t) => {
  const base = tmpBase(t);
  applyMemoryAction(5, { action: "add", content: "apple pie\nbanana\napple tart", baseDir: base });
  const r = applyMemoryAction(5, { action: "remove", oldText: "apple", baseDir: base });
  assert.equal(r.removed, 2);
  assert.equal(r.content, "- banana\n");
  const r2 = applyMemoryAction(5, { action: "remove", oldText: "zzz-absent", baseDir: base });
  assert.equal(r2.removed, 0);
  assert.equal(r2.content, "- banana\n");
  assert.throws(() => applyMemoryAction(5, { action: "remove", baseDir: base }), /Thiếu oldText/);
});
