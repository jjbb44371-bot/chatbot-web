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

test("bad userIds are rejected with TypeError", (t) => {
  const base = tmpBase(t);
  for (const bad of [0, -3, 1.5, "abc", "", "12x", null, undefined, NaN, {}, "  "])
    assert.throws(() => memoryPaths(bad, base), TypeError, String(bad));
  assert.throws(() => readMemory(0, base), /userId/);
  assert.throws(() => applyMemoryAction("nope", { action: "read", baseDir: base }), /userId/);
});
