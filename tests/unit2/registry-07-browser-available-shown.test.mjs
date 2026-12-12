import { test } from "node:test";
import assert from "node:assert/strict";
import { toolsForProfile, isReadOnlyTool, TOOL_REGISTRY } from "../../coding-agent/src/agent/tool-registry.js";
const names = (profile, depth = 0, browserAvailable = true) => toolsForProfile(profile, depth, browserAvailable).map((t) => t.function.name);

test("browserAvailable=true exposes exactly the five browser tools", () => {
  const b = names("build", 0, true).filter((x) => x.startsWith("browser_")).sort();
  assert.deepEqual(b, ["browser_act", "browser_close", "browser_open", "browser_screenshot", "browser_snapshot"]);
  assert.ok(TOOL_REGISTRY.has("browser_open"));
});
