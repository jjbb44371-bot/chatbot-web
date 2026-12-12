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

test("memory replace: success rewrites; missing needle throws; missing oldText throws", (t) => {
  const base = tmpBase(t);
  applyMemoryAction(3, { action: "add", content: "old fact", baseDir: base });
  const r = applyMemoryAction(3, { action: "replace", oldText: "old fact", content: "new fact", baseDir: base });
  assert.equal(r.replaced, true);
  assert.match(r.content, /new fact/);
  assert.ok(!r.content.includes("old fact"), r.content);
  assert.throws(() => applyMemoryAction(3, { action: "replace", oldText: "not there", content: "x", baseDir: base }), /Không tìm thấy/);
  assert.throws(() => applyMemoryAction(3, { action: "replace", content: "x", baseDir: base }), /Thiếu oldText/);
});
