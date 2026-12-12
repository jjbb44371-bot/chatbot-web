import { test } from "node:test";
import assert from "node:assert/strict";
import { parseSkillFile, validateSkill, advertisedSkills } from "../../coding-agent/src/services/skills.js";

test("parseSkillFile: broken frontmatter falls back to empty data with raw body", () => {
  const text = "---\nname: [unclosed\n---\nBody";
  const p = parseSkillFile(text, "x");
  assert.equal(p.name, "");
  assert.equal(p.description, "");
  assert.equal(p.autoinvokeHidden, false);
  assert.ok(p.body.includes("name: [unclosed"), p.body);
  assert.ok(p.body.includes("Body"), p.body);
});
