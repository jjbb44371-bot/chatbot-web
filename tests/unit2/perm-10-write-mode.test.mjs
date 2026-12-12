import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluatePermission } from "../../coding-agent/src/agent/permissions.js";
const ctx = (mode, profile = "build") => ({ mode, profile, workspaceRoot: "/workspace/project" });
const eff = (tool, args, mode, profile) => evaluatePermission(tool, args, ctx(mode, profile)).effect;

test("write inside workspace: ask -> ask, auto/accept -> allow", () => {
  const args = { path: "src/new.js", content: "x" };
  assert.equal(eff("write", args, "ask"), "ask");
  assert.equal(eff("write", args, "auto"), "allow");
  assert.equal(eff("write", args, "accept"), "allow");
});
