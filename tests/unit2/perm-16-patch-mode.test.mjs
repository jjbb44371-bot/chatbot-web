import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluatePermission } from "../../coding-agent/src/agent/permissions.js";
const ctx = (mode, profile = "build") => ({ mode, profile, workspaceRoot: "/workspace/project" });
const eff = (tool, args, mode, profile) => evaluatePermission(tool, args, ctx(mode, profile)).effect;

test("valid in-workspace patch: ask -> ask, auto/accept -> allow, resource lists targets", () => {
  const p = ["*** Begin Patch", "*** Update File: src/a.js", "@@", " ctx", "-old", "+new", "*** Add File: src/b.js", "+hello", "*** End Patch"].join("\n");
  assert.equal(eff("patch", { patch: p }, "ask"), "ask");
  assert.equal(eff("patch", { patch: p }, "auto"), "allow");
  assert.equal(eff("patch", { patch: p }, "accept"), "allow");
  const r = evaluatePermission("patch", { patch: p }, ctx("accept"));
  assert.ok(r.resource.includes("src/a.js") && r.resource.includes("src/b.js"), r.resource);
});
