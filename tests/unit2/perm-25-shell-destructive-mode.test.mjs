import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluatePermission } from "../../coding-agent/src/agent/permissions.js";
const ctx = (mode, profile = "build") => ({ mode, profile, workspaceRoot: "/workspace/project" });
const eff = (tool, args, mode, profile) => evaluatePermission(tool, args, ctx(mode, profile)).effect;

test("destructive in-workspace shell (rm/find-delete/shred): ask/auto -> ask, accept -> allow", () => {
  for (const command of ["rm local.txt", "find . -name '*.tmp' -delete", "shred secret-copy.txt"]) {
    assert.equal(eff("shell", { command }, "auto"), "ask", command);
    assert.equal(eff("shell", { command }, "ask"), "ask", command);
    assert.equal(eff("shell", { command }, "accept"), "allow", command);
  }
});
