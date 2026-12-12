import { test } from "node:test";
import assert from "node:assert/strict";
import { parseSkillFile, validateSkill, advertisedSkills } from "../../coding-agent/src/services/skills.js";

test("advertisedSkills keeps described non-hidden non-global-home skills only", () => {
  const mk = (over) => ({ id: "x", description: "d", autoinvokeHidden: false, scope: "project", ...over });
  const list = [
    mk({ id: "keep-project" }),
    mk({ id: "keep-builtin", scope: "builtin" }),
    mk({ id: "drop-global-home", scope: "global-home" }),
    mk({ id: "drop-hidden", autoinvokeHidden: true }),
    mk({ id: "drop-nodesc", description: "" }),
  ];
  assert.deepEqual(advertisedSkills(list).map((s) => s.id), ["keep-project", "keep-builtin"]);
  assert.deepEqual(advertisedSkills([]), []);
});
