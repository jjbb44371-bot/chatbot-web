import { test } from "node:test";
import assert from "node:assert/strict";
import { toolsForProfile, isReadOnlyTool, TOOL_REGISTRY } from "../../coding-agent/src/agent/tool-registry.js";
const names = (profile, depth = 0, browserAvailable = true) => toolsForProfile(profile, depth, browserAvailable).map((t) => t.function.name);

test("isReadOnlyTool is false for mutating/interactive tools and unknown names", () => {
  for (const t of ["edit", "shell", "question", "write", "patch", "execute", "browser_open", "subagent", "memory", "shell_kill", "worktree_create", "no-such-tool"])
    assert.equal(isReadOnlyTool(t), false, t);
});
