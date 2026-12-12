import { test } from "node:test";
import assert from "node:assert/strict";
import { toolsForProfile, isReadOnlyTool, TOOL_REGISTRY } from "../../coding-agent/src/agent/tool-registry.js";
const names = (profile, depth = 0, browserAvailable = true) => toolsForProfile(profile, depth, browserAvailable).map((t) => t.function.name);

test("browserAvailable=false hides every browser_* tool", () => {
  const n = names("build", 0, false);
  assert.ok(!n.some((x) => x.startsWith("browser_")), n.filter((x) => x.startsWith("browser_")).join(","));
  assert.ok(names("build", 0, true).some((x) => x.startsWith("browser_")));
  assert.ok(n.includes("read"));
});
