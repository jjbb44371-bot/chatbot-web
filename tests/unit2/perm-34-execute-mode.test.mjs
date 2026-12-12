import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluatePermission } from "../../coding-agent/src/agent/permissions.js";
const ctx = (mode, profile = "build") => ({ mode, profile, workspaceRoot: "/workspace/project" });
const eff = (tool, args, mode, profile) => evaluatePermission(tool, args, ctx(mode, profile)).effect;

test("execute: build asks in ask mode, allows auto/accept; blank code denied", () => {
  assert.equal(eff("execute", { code: "return 1" }, "ask", "build"), "ask");
  assert.equal(eff("execute", { code: "return 1" }, "auto", "build"), "allow");
  assert.equal(eff("execute", { code: "return 1" }, "accept", "build"), "allow");
  for (const mode of ["ask", "auto", "accept"]) {
    assert.equal(eff("execute", { code: "   " }, mode, "build"), "deny", mode);
    assert.equal(eff("execute", {}, mode, "build"), "deny", mode);
  }
});
