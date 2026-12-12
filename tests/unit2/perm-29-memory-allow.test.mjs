import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluatePermission } from "../../coding-agent/src/agent/permissions.js";
const ctx = (mode, profile = "build") => ({ mode, profile, workspaceRoot: "/workspace/project" });
const eff = (tool, args, mode, profile) => evaluatePermission(tool, args, ctx(mode, profile)).effect;

test("memory tool allowed for every profile/mode; resource is target (default memory)", () => {
  for (const profile of ["build", "plan", "explore"])
    for (const mode of ["ask", "auto", "accept"])
      assert.equal(eff("memory", { action: "read" }, mode, profile), "allow", profile + "/" + mode);
  assert.equal(evaluatePermission("memory", {}, ctx("ask")).resource, "memory");
  assert.equal(evaluatePermission("memory", { target: "user" }, ctx("ask")).resource, "user");
});
