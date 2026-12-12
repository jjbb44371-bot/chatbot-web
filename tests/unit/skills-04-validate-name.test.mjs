import { test } from "node:test";
import assert from "node:assert/strict";
import { validateSkill, parseSkillFile } from "../../coding-agent/src/services/skills.js";

const parsed = (name) => parseSkillFile(`---\nname: ${name}\ndescription: ok\n---\nB\n`, "x");

test("missing name warns", () => {
  const p = parseSkillFile("---\ndescription: ok\n---\nB\n", "x");
  assert.ok(validateSkill(p).some((w) => /thiếu trường name/.test(w)));
});

test("invalid name shapes warn (uppercase, underscore, double dash, leading/trailing dash)", () => {
  for (const bad of ["MySkill", "my_skill", "my--skill", "-leading", "trailing-", "with space", "dot.name"]) {
    assert.ok(validateSkill(parsed(bad)).some((w) => /không hợp lệ/.test(w)), bad);
  }
});

test("valid names produce no name warnings", () => {
  for (const good of ["a", "my-skill", "skill-2", "a1-b2-c3"])
    assert.ok(!validateSkill(parsed(good), good).some((w) => /name/.test(w)), good);
});

test("name longer than 64 chars warns about length", () => {
  const long = "a".repeat(65);
  assert.ok(validateSkill(parsed(long), long).some((w) => /dài hơn 64/.test(w)));
  assert.ok(!validateSkill(parsed("a".repeat(64)), "a".repeat(64)).some((w) => /dài hơn 64/.test(w)));
});

test("name not matching the directory name warns (and matches when equal)", () => {
  const warnings = validateSkill(parsed("other-name"), "dir-name");
  assert.ok(warnings.some((w) => /không khớp tên thư mục/.test(w)));
  assert.ok(!validateSkill(parsed("dir-name"), "dir-name").some((w) => /không khớp/.test(w)));
});
