import { test } from "node:test";
import assert from "node:assert/strict";
import { parseSkillFile } from "../../coding-agent/src/services/skills.js";

test("parseSkillFile reads name/description/license and trims the body", () => {
  const text = "---\nname: code-review\ndescription: Reviews code carefully\nlicense: MIT\ncompatibility: any agent\n---\n\n  Body line 1\n  Body line 2  \n";
  const p = parseSkillFile(text, "code-review");
  assert.equal(p.id, "code-review");
  assert.equal(p.name, "code-review");
  assert.equal(p.description, "Reviews code carefully");
  assert.equal(p.license, "MIT");
  assert.equal(p.compatibility, "any agent");
  assert.equal(p.body, "Body line 1\n  Body line 2");
  assert.equal(p.autoinvokeHidden, false);
});

test("quoted YAML strings are unquoted (double and single)", () => {
  const text = "---\nname: \"quoted-skill\"\ndescription: 'It does: useful things'\n---\nBody\n";
  const p = parseSkillFile(text, "quoted-skill");
  assert.equal(p.name, "quoted-skill");
  assert.equal(p.description, "It does: useful things");
});

test("allowed-tools (string) splits into an array; missing fields default empty", () => {
  const p = parseSkillFile("---\nname: tooly\nallowed-tools: read write shell\n---\nB\n", "tooly");
  assert.deepEqual(p.allowedTools, ["read", "write", "shell"]);
  const bare = parseSkillFile("plain body, no frontmatter", "bare");
  assert.equal(bare.name, "");
  assert.equal(bare.description, "");
  assert.deepEqual(bare.allowedTools, []);
  assert.deepEqual(bare.metadata, {});
});
