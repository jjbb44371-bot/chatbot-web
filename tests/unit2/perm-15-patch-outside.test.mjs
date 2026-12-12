import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluatePermission } from "../../coding-agent/src/agent/permissions.js";
const ctx = (mode, profile = "build") => ({ mode, profile, workspaceRoot: "/workspace/project" });
const eff = (tool, args, mode, profile) => evaluatePermission(tool, args, ctx(mode, profile)).effect;

test("patch targeting paths outside workspace -> deny in every mode", () => {
  for (const mode of ["ask", "auto", "accept"]) {
    const p1 = ["*** Begin Patch", "*** Update File: ../outside.txt", "@@", "-a", "+b", "*** End Patch"].join("\n");
    assert.equal(eff("patch", { patch: p1 }, mode), "deny", mode);
    const p2 = ["*** Begin Patch", "*** Add File: /etc/evil.txt", "+x", "*** End Patch"].join("\n");
    assert.equal(eff("patch", { patch: p2 }, mode), "deny", mode);
  }
});
