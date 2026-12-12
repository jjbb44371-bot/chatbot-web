import { test } from "node:test";
import assert from "node:assert/strict";
import { parseSkillFile, validateSkill, advertisedSkills } from "../../coding-agent/src/services/skills.js";

test("validateSkill: uppercase/underscore/leading or double hyphen names are invalid", () => {
  for (const name of ["Abc", "a_b", "-ab", "ab-", "a--b", "A B"]) {
    const ws = validateSkill({ name, description: "d", compatibility: "" }, null);
    assert.ok(ws.some((x) => /không hợp lệ/.test(x)), name + " -> " + JSON.stringify(ws));
  }
  assert.deepEqual(validateSkill({ name: "good-name1", description: "d", compatibility: "" }, null), []);
});
