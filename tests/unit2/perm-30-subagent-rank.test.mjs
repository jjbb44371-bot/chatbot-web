import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluatePermission } from "../../coding-agent/src/agent/permissions.js";
const ctx = (mode, profile = "build") => ({ mode, profile, workspaceRoot: "/workspace/project" });
const eff = (tool, args, mode, profile) => evaluatePermission(tool, args, ctx(mode, profile)).effect;

test("subagent profile rank pairs: cannot open a higher profile than the caller", () => {
  const one = (caller, wanted) => eff("subagent", { profile: wanted, task: "do it" }, "ask", caller);
  assert.equal(one("build", "build"), "allow");
  assert.equal(one("build", "plan"), "allow");
  assert.equal(one("build", "explore"), "allow");
  assert.equal(one("plan", "plan"), "allow");
  assert.equal(one("plan", "explore"), "allow");
  assert.equal(one("plan", "build"), "deny");
  assert.equal(one("explore", "explore"), "allow");
  assert.equal(one("explore", "plan"), "deny");
  assert.equal(one("explore", "build"), "deny");
  assert.equal(one("build", "turbo"), "deny");
  assert.equal(eff("subagent", { profile: "explore", task: "  " }, "ask", "build"), "deny");
  assert.equal(eff("subagent", { profile: "explore" }, "ask", "build"), "deny");
});
