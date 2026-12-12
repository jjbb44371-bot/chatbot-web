import { test } from "node:test";
import assert from "node:assert/strict";
import { parseSkillFile, validateSkill, advertisedSkills } from "../../coding-agent/src/services/skills.js";

test("parseSkillFile: metadata object values are stringified", () => {
  const text = "---\nname: s\ndescription: d\nmetadata:\n  version: 2\n  flag: true\n  author: Team\n---\nBody";
  const p = parseSkillFile(text, "s");
  assert.deepEqual(p.metadata, { version: "2", flag: "true", author: "Team" });
});
