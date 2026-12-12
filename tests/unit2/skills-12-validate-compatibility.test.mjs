import { test } from "node:test";
import assert from "node:assert/strict";
import { parseSkillFile, validateSkill, advertisedSkills } from "../../coding-agent/src/services/skills.js";

test("validateSkill: compatibility >500 warns; 500 exact and empty are fine", () => {
  const long = validateSkill({ name: "s", description: "d", compatibility: "c".repeat(501) }, null);
  assert.ok(long.some((x) => /compatibility dài hơn 500/.test(x)), JSON.stringify(long));
  assert.deepEqual(validateSkill({ name: "s", description: "d", compatibility: "c".repeat(500) }, null), []);
  assert.deepEqual(validateSkill({ name: "s", description: "d", compatibility: "" }, null), []);
});
