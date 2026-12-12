import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluatePermission } from "../../coding-agent/src/agent/permissions.js";
const ctx = (mode, profile = "build") => ({ mode, profile, workspaceRoot: "/workspace/project" });
const eff = (tool, args, mode, profile) => evaluatePermission(tool, args, ctx(mode, profile)).effect;

test("patch without *** Add/Update/Delete File lines -> deny (bad format)", () => {
  const bad = "*** Begin Patch\njust some text\n*** End Patch";
  assert.equal(eff("patch", { patch: bad }, "accept"), "deny");
  const bad2 = "Update File: src/a.js\n@@\n-x\n+y";
  assert.equal(eff("patch", { patch: bad2 }, "auto"), "deny");
  const r = evaluatePermission("patch", { patch: bad }, ctx("ask"));
  assert.match(r.reason || "", /định dạng|Patch/);
});
