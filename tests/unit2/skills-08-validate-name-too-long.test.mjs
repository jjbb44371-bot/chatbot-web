import { test } from "node:test";
import assert from "node:assert/strict";
import { parseSkillFile, validateSkill, advertisedSkills } from "../../coding-agent/src/services/skills.js";

test("validateSkill: name longer than 64 chars warns; exactly 64 does not", () => {
  const long = "a".repeat(65);
  const wLong = validateSkill({ name: long, description: "d", compatibility: "" }, null);
  assert.ok(wLong.some((x) => /dài hơn 64/.test(x)), JSON.stringify(wLong));
  const exact = validateSkill({ name: "a".repeat(64), description: "d", compatibility: "" }, null);
  assert.deepEqual(exact, []);
});
