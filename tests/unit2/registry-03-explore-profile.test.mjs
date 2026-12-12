import { test } from "node:test";
import assert from "node:assert/strict";
import { toolsForProfile, isReadOnlyTool, TOOL_REGISTRY } from "../../coding-agent/src/agent/tool-registry.js";
const names = (profile, depth = 0, browserAvailable = true) => toolsForProfile(profile, depth, browserAvailable).map((t) => t.function.name);

test("toolsForProfile explore is read-only surface: no edit/write/patch/shell/execute/worktree", () => {
  const n = names("explore", 0, true);
  for (const t of ["edit", "write", "patch", "shell", "execute", "worktree_create"])
    assert.ok(!n.includes(t), t);
  for (const t of ["read", "glob", "grep", "websearch", "skill"])
    assert.ok(n.includes(t), t);
});
