import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluatePermission } from "../../coding-agent/src/agent/permissions.js";
const ctx = (mode, profile = "build") => ({ mode, profile, workspaceRoot: "/workspace/project" });
const eff = (tool, args, mode, profile) => evaluatePermission(tool, args, ctx(mode, profile)).effect;

test("worktree: list always allow; create asks only in ask mode; remove allows only in accept", () => {
  for (const mode of ["ask", "auto", "accept"]) assert.equal(eff("worktree_list", {}, mode), "allow", mode);
  assert.equal(eff("worktree_create", { name: "w1" }, "ask"), "ask");
  assert.equal(eff("worktree_create", { name: "w1" }, "auto"), "allow");
  assert.equal(eff("worktree_create", { name: "w1" }, "accept"), "allow");
  assert.equal(eff("worktree_remove", { name: "w1" }, "ask"), "ask");
  assert.equal(eff("worktree_remove", { name: "w1" }, "auto"), "ask");
  assert.equal(eff("worktree_remove", { name: "w1" }, "accept"), "allow");
});
