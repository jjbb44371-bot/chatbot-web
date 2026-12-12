import { test } from "node:test";
import assert from "node:assert/strict";
import { toolsForProfile, isReadOnlyTool, TOOL_REGISTRY } from "../../coding-agent/src/agent/tool-registry.js";
const names = (profile, depth = 0, browserAvailable = true) => toolsForProfile(profile, depth, browserAvailable).map((t) => t.function.name);

test("depth1 (subagent child) has no question tool; depth0 does", () => {
  assert.ok(names("build", 0).includes("question"));
  assert.ok(!names("build", 1).includes("question"));
  assert.ok(!names("plan", 1).includes("question"));
  assert.ok(!names("explore", 2).includes("question"));
});
