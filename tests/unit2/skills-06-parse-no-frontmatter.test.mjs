import { test } from "node:test";
import assert from "node:assert/strict";
import { parseSkillFile, validateSkill, advertisedSkills } from "../../coding-agent/src/services/skills.js";

test("parseSkillFile: no frontmatter -> empty fields, body is the whole trimmed text", () => {
  const p = parseSkillFile("\n  Hello body\nsecond line  \n", "myid");
  assert.equal(p.id, "myid");
  assert.equal(p.name, "");
  assert.equal(p.description, "");
  assert.equal(p.license, "");
  assert.deepEqual(p.allowedTools, []);
  assert.deepEqual(p.metadata, {});
  assert.equal(p.body, "Hello body\nsecond line");
  assert.equal(p.autoinvokeHidden, false);
});
