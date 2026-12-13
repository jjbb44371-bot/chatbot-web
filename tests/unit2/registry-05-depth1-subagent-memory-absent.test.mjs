import { test } from "node:test";
import assert from "node:assert/strict";
import { toolsForProfile, MAX_SUBAGENT_DEPTH, isReadOnlyTool, TOOL_REGISTRY } from "../../coding-agent/src/agent/tool-registry.js";
const names = (profile, depth = 0, browserAvailable = true, maxDepth) => toolsForProfile(profile, depth, browserAvailable, maxDepth).map((t) => t.function.name);

test("depth1: vẫn có subagent (lồng tới 3 tầng như Claude) nhưng không có memory/question", () => {
  const child = names("build", 1);
  assert.ok(child.includes("subagent"), "subagent còn ở tầng 1");
  assert.ok(!child.includes("memory"));
  assert.ok(!child.includes("question"));
  assert.ok(child.includes("read") && child.includes("edit") && child.includes("shell") && child.includes("execute"));
  assert.ok(names("build", 0).includes("subagent") && names("build", 0).includes("memory"));
});

test("mặc định độ sâu 3 tầng: tầng 2 còn subagent, tầng 3 hết subagent", () => {
  assert.equal(MAX_SUBAGENT_DEPTH, 3);
  assert.ok(names("build", 2).includes("subagent"));
  assert.ok(!names("build", 3).includes("subagent"));
});

test("CHATBOT_MAX_SUBAGENT_SPAWN_DEPTH=1 tắt lồng subagent", () => {
  assert.ok(!names("build", 1, true, 1).includes("subagent"));
  assert.ok(names("build", 0, true, 1).includes("subagent"));
});
