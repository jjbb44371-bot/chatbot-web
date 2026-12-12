import { test } from "node:test";
import assert from "node:assert/strict";
import { parseSkillFile, validateSkill, advertisedSkills } from "../../coding-agent/src/services/skills.js";

test("validateSkill: name not matching directory name warns", () => {
  const ws = validateSkill({ name: "foo", description: "d", compatibility: "" }, "bar");
  assert.ok(ws.some((x) => /không khớp tên thư mục/.test(x)), JSON.stringify(ws));
  assert.deepEqual(validateSkill({ name: "foo", description: "d", compatibility: "" }, "foo"), []);
  assert.deepEqual(validateSkill({ name: "foo", description: "d", compatibility: "" }, null), []);
});
