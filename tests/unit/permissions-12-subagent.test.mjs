import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluatePermission } from "../../coding-agent/src/agent/permissions.js";

const ctx = (profile) => ({ profile, mode: "auto", workspaceRoot: "/workspace/project" });
const call = (profile, wanted, task = "do the thing") =>
  evaluatePermission("subagent", { profile: wanted, task }, ctx(profile));

test("rank gate: a session may only spawn subagents at or below its own rank", () => {
  // explore(0) < plan(1) < build(2)
  assert.equal(call("explore", "explore").effect, "allow");
  assert.equal(call("explore", "plan").effect, "deny");
  assert.equal(call("explore", "build").effect, "deny");
  assert.equal(call("plan", "explore").effect, "allow");
  assert.equal(call("plan", "plan").effect, "allow");
  assert.equal(call("plan", "build").effect, "deny");
  assert.equal(call("build", "explore").effect, "allow");
  assert.equal(call("build", "plan").effect, "allow");
  assert.equal(call("build", "build").effect, "allow");
});

test("default wanted profile is explore, which any session may spawn", () => {
  const r = evaluatePermission("subagent", { task: "t" }, ctx("explore"));
  assert.equal(r.effect, "allow");
  assert.equal(r.resource, "explore");
});

test("invalid wanted profile denied; empty profile falls back to the explore default", () => {
  assert.equal(call("build", "superuser").effect, "deny");
  const fallback = evaluatePermission("subagent", { profile: "", task: "t" }, ctx("build"));
  assert.equal(fallback.effect, "allow");
  assert.equal(fallback.resource, "explore");
});

test("missing/blank task denied even when rank is fine", () => {
  assert.equal(call("build", "explore", "").effect, "deny");
  assert.equal(call("build", "explore", "   ").effect, "deny");
  assert.equal(evaluatePermission("subagent", { profile: "explore" }, ctx("build")).effect, "deny");
});
