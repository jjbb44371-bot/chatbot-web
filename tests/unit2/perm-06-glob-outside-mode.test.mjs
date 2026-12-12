import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluatePermission } from "../../coding-agent/src/agent/permissions.js";
const ctx = (mode, profile = "build") => ({ mode, profile, workspaceRoot: "/workspace/project" });
const eff = (tool, args, mode, profile) => evaluatePermission(tool, args, ctx(mode, profile)).effect;

test("glob outside workspace: ask/auto -> ask, accept -> allow", () => {
  assert.equal(eff("glob", { path: "/etc", pattern: "*" }, "ask"), "ask");
  assert.equal(eff("glob", { path: "/etc", pattern: "*" }, "auto"), "ask");
  assert.equal(eff("glob", { path: "/etc", pattern: "*" }, "accept"), "allow");
  assert.equal(eff("glob", { path: "../elsewhere", pattern: "**/*.js" }, "auto"), "ask");
});
