import { test } from "node:test";
import assert from "node:assert/strict";
import { validateSkill } from "../../coding-agent/src/services/skills.js";

const base = { name: "ok-skill", description: "fine", compatibility: "" };

test("missing description warns it will not be advertised", () => {
  const w = validateSkill({ ...base, description: "" });
  assert.ok(w.some((x) => /thiếu description/.test(x)));
});

test("description longer than 1024 chars warns; exactly 1024 does not", () => {
  assert.ok(validateSkill({ ...base, description: "d".repeat(1025) }).some((w) => /dài hơn 1024/.test(w)));
  assert.ok(!validateSkill({ ...base, description: "d".repeat(1024) }).some((w) => /1024/.test(w)));
});

test("compatibility longer than 500 chars warns", () => {
  assert.ok(validateSkill({ ...base, compatibility: "c".repeat(501) }).some((w) => /compatibility dài hơn 500/.test(w)));
  assert.ok(!validateSkill({ ...base, compatibility: "c".repeat(500) }).some((w) => /500/.test(w)));
});

test("a fully valid skill produces zero warnings", () => {
  assert.deepEqual(validateSkill(base, "ok-skill"), []);
});
