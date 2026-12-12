import { test } from "node:test";
import assert from "node:assert/strict";
import { parseSkillFile, validateSkill, advertisedSkills } from "../../coding-agent/src/services/skills.js";

test("parseSkillFile: allowedTools camelCase fallback; allowed-tools wins when both present", () => {
  const camel = parseSkillFile("---\nname: s\ndescription: d\nallowedTools: read write\n---\nB", "s");
  assert.deepEqual(camel.allowedTools, ["read", "write"]);
  const both = parseSkillFile("---\nname: s\ndescription: d\nallowed-tools: read\nallowedTools: write edit\n---\nB", "s");
  assert.deepEqual(both.allowedTools, ["read"]);
  const none = parseSkillFile("---\nname: s\ndescription: d\n---\nB", "s");
  assert.deepEqual(none.allowedTools, []);
});
