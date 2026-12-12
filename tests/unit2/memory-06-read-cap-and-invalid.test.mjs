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

test("readMemory caps each file at CAP_CHARS while display stays raw; invalid action/target throw", (t) => {
  const base = tmpBase(t);
  const p = memoryPaths(9, base);
  fs.mkdirSync(p.dir, { recursive: true });
  fs.writeFileSync(p.memory, "x".repeat(5000));
  fs.writeFileSync(p.user, "short user note");
  const read = readMemory(9, base);
  assert.equal(read.memory.length, CAP_CHARS);
  assert.equal(read.user, "short user note");
  assert.ok(read.combined.includes("short user note"));
  assert.equal(formatMemoryForDisplay(9, base).memory.length, 5000);
  assert.throws(() => applyMemoryAction(9, { action: "frobnicate", baseDir: base }), /action không hợp lệ/);
  assert.throws(() => applyMemoryAction(9, { action: "read", target: "vault", baseDir: base }), /target không hợp lệ/);
  assert.throws(() => applyMemoryAction(9, { action: "add", content: "  \n ", baseDir: base }), /trống/);
});
