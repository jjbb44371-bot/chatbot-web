import { test } from "node:test";
import assert from "node:assert/strict";
import { parseSkillFile, validateSkill, advertisedSkills } from "../../coding-agent/src/services/skills.js";

test("validateSkill: missing name warns (and only about the name when description present)", () => {
  const ws = validateSkill({ name: "", description: "d", compatibility: "" }, null);
  assert.ok(ws.some((x) => /thiếu trường name/.test(x)), JSON.stringify(ws));
  assert.equal(ws.length, 1, JSON.stringify(ws));
});
