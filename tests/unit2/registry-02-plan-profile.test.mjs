import { test } from "node:test";
import assert from "node:assert/strict";
import { toolsForProfile, isReadOnlyTool, TOOL_REGISTRY } from "../../coding-agent/src/agent/tool-registry.js";
const names = (profile, depth = 0, browserAvailable = true) => toolsForProfile(profile, depth, browserAvailable).map((t) => t.function.name);

test("toolsForProfile plan has no edit/write/patch/shell/execute/worktree tools", () => {
  const n = names("plan", 0, true);
  for (const t of ["edit", "write", "patch", "shell", "shell_status", "shell_kill", "shell_write", "execute", "worktree_create", "worktree_list", "worktree_remove"])
    assert.ok(!n.includes(t), t + " must be absent for plan");
  for (const t of ["read", "glob", "grep", "websearch", "webfetch", "skill", "question", "subagent"])
    assert.ok(n.includes(t), t + " missing for plan");
});
