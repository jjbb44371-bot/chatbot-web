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

test("memoryPaths: per-user dir with MEMORY.md/USER.md under the given baseDir; numeric strings normalize", (t) => {
  const base = tmpBase(t);
  const p = memoryPaths(42, base);
  assert.equal(p.dir, path.join(base, "42"));
  assert.equal(p.memory, path.join(base, "42", "MEMORY.md"));
  assert.equal(p.user, path.join(base, "42", "USER.md"));
  assert.equal(p.memoryPath, p.memory);
  assert.equal(memoryPaths("42", base).dir, p.dir);
  assert.equal(memoryPaths(7, base).dir, path.join(base, "7"));
});
