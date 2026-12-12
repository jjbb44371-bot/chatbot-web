import { test } from "node:test";
import assert from "node:assert/strict";
import { toolsForProfile, isReadOnlyTool, TOOL_REGISTRY } from "../../coding-agent/src/agent/tool-registry.js";
const names = (profile, depth = 0, browserAvailable = true) => toolsForProfile(profile, depth, browserAvailable).map((t) => t.function.name);

test("isReadOnlyTool is true for read/glob/grep/websearch/webfetch/skill/shell_status/browser_snapshot (+worktree_list)", () => {
  for (const t of ["read", "glob", "grep", "websearch", "webfetch", "skill", "shell_status", "browser_snapshot", "worktree_list"])
    assert.equal(isReadOnlyTool(t), true, t);
});
