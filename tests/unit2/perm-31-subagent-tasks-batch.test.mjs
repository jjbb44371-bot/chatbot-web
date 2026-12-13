import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluatePermission } from "../../coding-agent/src/agent/permissions.js";
const ctx = (mode, profile = "build") => ({ mode, profile, workspaceRoot: "/workspace/project" });
const eff = (tool, args, mode, profile) => evaluatePermission(tool, args, ctx(mode, profile)).effect;

test("subagent tasks[] batch passes the outer gate (rank checked later); resource không cắt số lượng", () => {
  const r = evaluatePermission("subagent", { tasks: [{ profile: "build", task: "a" }, { profile: "build", task: "b" }] }, ctx("ask", "explore"));
  assert.equal(r.effect, "allow");
  assert.equal(r.resource, "batch:2");
  const many = { tasks: Array.from({ length: 5 }, () => ({ profile: "build", task: "x" })) };
  assert.equal(evaluatePermission("subagent", many, ctx("ask", "explore")).resource, "batch:5");
  // empty tasks[] falls through to the single-task rules
  assert.equal(eff("subagent", { tasks: [], profile: "build", task: "t" }, "ask", "explore"), "deny");
  assert.equal(eff("subagent", { tasks: [], profile: "explore", task: "t" }, "ask", "explore"), "allow");
});
