import { test } from "node:test";
import assert from "node:assert/strict";
import { parseSkillFile, validateSkill, advertisedSkills } from "../../coding-agent/src/services/skills.js";

test("parseSkillFile: name/description/license/compatibility/allowed-tools string", () => {
  const text = ["---", "name: my-skill", "description: Does useful things", "license: MIT", "compatibility: Node >= 18", "allowed-tools: read grep  shell_status", "---", "", "# Body heading", "Instructions here."].join("\n");
  const p = parseSkillFile(text, "my-skill");
  assert.equal(p.id, "my-skill");
  assert.equal(p.name, "my-skill");
  assert.equal(p.description, "Does useful things");
  assert.equal(p.license, "MIT");
  assert.equal(p.compatibility, "Node >= 18");
  assert.deepEqual(p.allowedTools, ["read", "grep", "shell_status"]);
  assert.match(p.body, /Body heading/);
  assert.equal(p.autoinvokeHidden, false);
});
