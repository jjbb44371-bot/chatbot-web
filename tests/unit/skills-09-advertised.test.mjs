import { test } from "node:test";
import assert from "node:assert/strict";
import { advertisedSkills } from "../../coding-agent/src/services/skills.js";

const skill = (over) => ({ id: "s", description: "d", autoinvokeHidden: false, scope: "project", ...over });

test("advertisedSkills keeps described, non-hidden, non-global-home skills", () => {
  const input = [
    skill({ id: "kept-1" }),
    skill({ id: "kept-builtin", scope: "builtin" }),
    skill({ id: "no-description", description: "" }),
    skill({ id: "autoinvoke-hidden", autoinvokeHidden: true }),
    skill({ id: "global-home-one", scope: "global-home" }),
  ];
  assert.deepEqual(advertisedSkills(input).map((s) => s.id), ["kept-1", "kept-builtin"]);
});

test("each filter criterion independently removes a skill", () => {
  assert.deepEqual(advertisedSkills([skill({ description: undefined })]), []);
  assert.deepEqual(advertisedSkills([skill({ autoinvokeHidden: true })]), []);
  assert.deepEqual(advertisedSkills([skill({ scope: "global-home" })]), []);
  assert.equal(advertisedSkills([skill({ scope: "global-config" })]).length, 1);
  assert.deepEqual(advertisedSkills([]), []);
});
