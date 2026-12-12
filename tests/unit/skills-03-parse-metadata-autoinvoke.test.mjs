import { test } from "node:test";
import assert from "node:assert/strict";
import { parseSkillFile } from "../../coding-agent/src/services/skills.js";

test("nested metadata map is flattened to strings", () => {
  const text = [
    "---",
    "name: meta-skill",
    "description: Has metadata",
    "metadata:",
    '  opencode/autoinvoke: "false"',
    "  author: unit-test",
    "  version: 3",
    "---",
    "Body",
  ].join("\n");
  const p = parseSkillFile(text, "meta-skill");
  assert.equal(p.metadata["opencode/autoinvoke"], "false");
  assert.equal(p.metadata.author, "unit-test");
  assert.equal(p.metadata.version, "3");
});

test("metadata opencode/autoinvoke=false hides the skill from autoinvocation", () => {
  const text = "---\nname: hidden-one\ndescription: d\nmetadata:\n  opencode/autoinvoke: \"false\"\n---\nB\n";
  assert.equal(parseSkillFile(text, "hidden-one").autoinvokeHidden, true);
  const shown = parseSkillFile("---\nname: shown-one\ndescription: d\nmetadata:\n  opencode/autoinvoke: \"true\"\n---\nB\n", "shown-one");
  assert.equal(shown.autoinvokeHidden, false);
});

test("disable-model-invocation: true also sets autoinvokeHidden", () => {
  const text = "---\nname: manual-only\ndescription: d\ndisable-model-invocation: true\n---\nB\n";
  assert.equal(parseSkillFile(text, "manual-only").autoinvokeHidden, true);
});
