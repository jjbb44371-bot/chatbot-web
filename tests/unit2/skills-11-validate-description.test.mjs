import { test } from "node:test";
import assert from "node:assert/strict";
import { parseSkillFile, validateSkill, advertisedSkills } from "../../coding-agent/src/services/skills.js";

test("validateSkill: empty description warns; >1024 warns; exactly 1024 ok", () => {
  const empty = validateSkill({ name: "s", description: "", compatibility: "" }, null);
  assert.ok(empty.some((x) => /thiếu description/.test(x)), JSON.stringify(empty));
  const long = validateSkill({ name: "s", description: "d".repeat(1025), compatibility: "" }, null);
  assert.ok(long.some((x) => /dài hơn 1024/.test(x)), JSON.stringify(long));
  assert.deepEqual(validateSkill({ name: "s", description: "d".repeat(1024), compatibility: "" }, null), []);
});
