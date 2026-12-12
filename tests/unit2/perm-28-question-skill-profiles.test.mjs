import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluatePermission } from "../../coding-agent/src/agent/permissions.js";
const ctx = (mode, profile = "build") => ({ mode, profile, workspaceRoot: "/workspace/project" });
const eff = (tool, args, mode, profile) => evaluatePermission(tool, args, ctx(mode, profile)).effect;

test("question and skill allowed for every profile (build/plan/explore)", () => {
  for (const profile of ["build", "plan", "explore"]) {
    assert.equal(eff("question", { question: "Pick one?" }, "ask", profile), "allow", profile);
    assert.equal(eff("skill", { id: "some-skill" }, "ask", profile), "allow", profile);
  }
  assert.equal(evaluatePermission("question", { question: "Q?" }, ctx("ask")).resource, "Q?");
  assert.equal(evaluatePermission("skill", { id: "abc" }, ctx("ask")).resource, "abc");
});
