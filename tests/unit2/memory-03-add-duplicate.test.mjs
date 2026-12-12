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

test("memory add: bullets prefixed, exact duplicates ignored (within call and across calls)", (t) => {
  const base = tmpBase(t);
  const r1 = applyMemoryAction(7, { action: "add", content: "hello\nhello\nworld", baseDir: base });
  assert.equal(r1.added, 2);
  assert.equal(r1.content, "- hello\n- world\n");
  const r2 = applyMemoryAction(7, { action: "add", content: "hello", baseDir: base });
  assert.equal(r2.added, 0);
  assert.equal(r2.content, "- hello\n- world\n");
  const r3 = applyMemoryAction(7, { action: "add", content: "- already bullet", baseDir: base });
  assert.equal(r3.added, 1);
  assert.match(r3.content, /- already bullet/);
  // user target is a separate file
    const ru = applyMemoryAction(7, { action: "add", target: "user", content: "likes tea", baseDir: base });
  assert.match(ru.content, /likes tea/);
  assert.ok(!readMemory(7, base).memory.includes("likes tea"));
  assert.match(readMemory(7, base).user, /likes tea/);
});
