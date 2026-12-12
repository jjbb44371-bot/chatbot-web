import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluatePermission } from "../../coding-agent/src/agent/permissions.js";

const ctx = (mode) => ({ mode, profile: "build", workspaceRoot: "/workspace/project" });

test("worktree_list always allowed", () => {
  for (const mode of ["ask", "auto", "accept"])
    assert.equal(evaluatePermission("worktree_list", {}, ctx(mode)).effect, "allow");
});

test("worktree_create: ask in ask mode, allow in auto/accept", () => {
  assert.equal(evaluatePermission("worktree_create", { name: "feat" }, ctx("ask")).effect, "ask");
  assert.equal(evaluatePermission("worktree_create", { name: "feat" }, ctx("auto")).effect, "allow");
  const r = evaluatePermission("worktree_create", { name: "feat" }, ctx("accept"));
  assert.equal(r.effect, "allow");
  assert.equal(r.resource, "feat");
});

test("worktree_remove: ask in ask/auto, allow only in accept", () => {
  assert.equal(evaluatePermission("worktree_remove", { name: "feat" }, ctx("ask")).effect, "ask");
  assert.equal(evaluatePermission("worktree_remove", { name: "feat" }, ctx("auto")).effect, "ask");
  assert.equal(evaluatePermission("worktree_remove", { name: "feat" }, ctx("accept")).effect, "allow");
});
