import { test } from "node:test";
import assert from "node:assert/strict";
import { parseSkillFile, validateSkill, advertisedSkills } from "../../coding-agent/src/services/skills.js";

test("parseSkillFile: metadata opencode/autoinvoke=false hides from autoinvoke (case-insensitive)", () => {
  const hidden = parseSkillFile('---\nname: s\ndescription: d\nmetadata:\n  opencode/autoinvoke: "false"\n---\nB', "s");
  assert.equal(hidden.autoinvokeHidden, true);
  const upper = parseSkillFile('---\nname: s\ndescription: d\nmetadata:\n  opencode/autoinvoke: "FALSE"\n---\nB', "s");
  assert.equal(upper.autoinvokeHidden, true);
  const shown = parseSkillFile('---\nname: s\ndescription: d\nmetadata:\n  opencode/autoinvoke: "true"\n---\nB', "s");
  assert.equal(shown.autoinvokeHidden, false);
});
