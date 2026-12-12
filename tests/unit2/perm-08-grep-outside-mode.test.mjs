import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluatePermission } from "../../coding-agent/src/agent/permissions.js";
const ctx = (mode, profile = "build") => ({ mode, profile, workspaceRoot: "/workspace/project" });
const eff = (tool, args, mode, profile) => evaluatePermission(tool, args, ctx(mode, profile)).effect;

test("grep outside workspace: ask/auto -> ask, accept -> allow", () => {
  assert.equal(eff("grep", { path: "/var/log", pattern: "err" }, "ask"), "ask");
  assert.equal(eff("grep", { path: "/var/log", pattern: "err" }, "auto"), "ask");
  assert.equal(eff("grep", { path: "/var/log", pattern: "err" }, "accept"), "allow");
});
