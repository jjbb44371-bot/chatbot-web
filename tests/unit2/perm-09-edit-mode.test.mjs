import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluatePermission } from "../../coding-agent/src/agent/permissions.js";
const ctx = (mode, profile = "build") => ({ mode, profile, workspaceRoot: "/workspace/project" });
const eff = (tool, args, mode, profile) => evaluatePermission(tool, args, ctx(mode, profile)).effect;

test("edit inside workspace: ask -> ask, auto/accept -> allow", () => {
  const args = { path: "src/a.js", oldText: "a", newText: "b" };
  assert.equal(eff("edit", args, "ask"), "ask");
  assert.equal(eff("edit", args, "auto"), "allow");
  assert.equal(eff("edit", args, "accept"), "allow");
});
