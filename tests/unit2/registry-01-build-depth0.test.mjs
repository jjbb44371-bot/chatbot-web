import { test } from "node:test";
import assert from "node:assert/strict";
import { toolsForProfile, isReadOnlyTool, TOOL_REGISTRY } from "../../coding-agent/src/agent/tool-registry.js";
const names = (profile, depth = 0, browserAvailable = true) => toolsForProfile(profile, depth, browserAvailable).map((t) => t.function.name);

test("toolsForProfile build depth0 includes edit/write/patch/shell/execute/worktree/question/subagent/memory/browser", () => {
  const n = names("build", 0, true);
  for (const t of ["read", "glob", "grep", "edit", "write", "patch", "shell", "execute", "worktree_create", "worktree_list", "worktree_remove", "question", "subagent", "memory", "skill", "websearch", "webfetch", "browser_open"])
    assert.ok(n.includes(t), t + " missing in " + n.join(","));
});
