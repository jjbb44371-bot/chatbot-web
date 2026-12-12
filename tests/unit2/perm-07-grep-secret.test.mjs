import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluatePermission } from "../../coding-agent/src/agent/permissions.js";
const ctx = (mode, profile = "build") => ({ mode, profile, workspaceRoot: "/workspace/project" });
const eff = (tool, args, mode, profile) => evaluatePermission(tool, args, ctx(mode, profile)).effect;

test("grep on secret path denied in every mode", () => {
  for (const mode of ["ask", "auto", "accept"]) {
    assert.equal(eff("grep", { path: ".env.production", pattern: "KEY" }, mode), "deny", mode);
    assert.equal(eff("grep", { path: "config/secrets", pattern: "x" }, mode), "deny", mode);
    assert.equal(eff("grep", { path: "src", pattern: "todo" }, mode), "allow", mode);
  }
});
