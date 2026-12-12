import { test } from "node:test";
import assert from "node:assert/strict";
import { parseSkillFile } from "../../coding-agent/src/services/skills.js";

test("literal block scalar | keeps line breaks in description", () => {
  const text = "---\nname: lit-skill\ndescription: |\n  line one\n  line two\n---\nBody\n";
  const p = parseSkillFile(text, "lit-skill");
  assert.equal(p.description, "line one\nline two");
});

test("folded block scalar > joins wrapped lines with spaces", () => {
  const text = "---\nname: fold-skill\ndescription: >\n  folded line\n  second part\n  third part\n---\nBody\n";
  const p = parseSkillFile(text, "fold-skill");
  assert.equal(p.description, "folded line second part third part");
  assert.ok(!p.description.includes("\n"));
});

test("block scalar body after frontmatter is untouched", () => {
  const text = "---\nname: b-skill\ndescription: |\n  first\n  second\n---\n# Heading\n\npara\n";
  const p = parseSkillFile(text, "b-skill");
  assert.equal(p.body, "# Heading\n\npara");
});
