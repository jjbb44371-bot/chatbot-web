import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluatePermission } from "../../coding-agent/src/agent/permissions.js";
const ctx = (mode, profile = "build") => ({ mode, profile, workspaceRoot: "/workspace/project" });
const eff = (tool, args, mode, profile) => evaluatePermission(tool, args, ctx(mode, profile)).effect;

test("plan/explore profiles hard-deny edit/write/shell/patch/execute even in accept; reads allowed", () => {
  const blocked = [
    ["edit", { path: "src/a.js", oldText: "a", newText: "b" }],
    ["write", { path: "src/a.js", content: "x" }],
    ["shell", { command: "npm test" }],
    ["patch", { patch: "*** Begin Patch\n*** Update File: src/a.js\n@@\n x\n*** End Patch" }],
    ["execute", { code: "return 1" }],
  ];
  for (const profile of ["plan", "explore"])
    for (const mode of ["ask", "auto", "accept"])
      for (const [tool, args] of blocked)
        assert.equal(eff(tool, args, mode, profile), "deny", profile + "/" + mode + "/" + tool);
  for (const profile of ["plan", "explore"]) {
    assert.equal(eff("read", { path: "src/a.js" }, "accept", profile), "allow", profile);
    assert.equal(eff("glob", { pattern: "**/*.js" }, "accept", profile), "allow", profile);
    assert.equal(eff("grep", { pattern: "x" }, "accept", profile), "allow", profile);
  }
  // contrast: build profile is not gated this way
  assert.equal(eff("edit", { path: "src/a.js", oldText: "a", newText: "b" }, "accept", "build"), "allow");
});
