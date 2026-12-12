import { test } from "node:test";
import assert from "node:assert/strict";
import { parseSkillFile, validateSkill, advertisedSkills } from "../../coding-agent/src/services/skills.js";

test("parseSkillFile: disable-model-invocation: true hides from autoinvoke", () => {
  const p = parseSkillFile("---\nname: s\ndescription: d\ndisable-model-invocation: true\n---\nB", "s");
  assert.equal(p.autoinvokeHidden, true);
  const q = parseSkillFile("---\nname: s\ndescription: d\ndisable-model-invocation: false\n---\nB", "s");
  assert.equal(q.autoinvokeHidden, false);
});
