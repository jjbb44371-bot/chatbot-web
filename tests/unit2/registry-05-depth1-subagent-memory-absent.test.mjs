import { test } from "node:test";
import assert from "node:assert/strict";
import { toolsForProfile, isReadOnlyTool, TOOL_REGISTRY } from "../../coding-agent/src/agent/tool-registry.js";
const names = (profile, depth = 0, browserAvailable = true) => toolsForProfile(profile, depth, browserAvailable).map((t) => t.function.name);

test("depth1 has no subagent/memory tools (depthZeroOnly) but keeps profile tools", () => {
  const child = names("build", 1);
  assert.ok(!child.includes("subagent"));
  assert.ok(!child.includes("memory"));
  assert.ok(child.includes("read") && child.includes("edit") && child.includes("shell") && child.includes("execute"));
  assert.ok(names("build", 0).includes("subagent") && names("build", 0).includes("memory"));
});
