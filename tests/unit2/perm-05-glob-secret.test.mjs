import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluatePermission } from "../../coding-agent/src/agent/permissions.js";
const ctx = (mode, profile = "build") => ({ mode, profile, workspaceRoot: "/workspace/project" });
const eff = (tool, args, mode, profile) => evaluatePermission(tool, args, ctx(mode, profile)).effect;

test("glob on secret path denied in every mode; inside allowed", () => {
  for (const mode of ["ask", "auto", "accept"]) {
    assert.equal(eff("glob", { path: ".env", pattern: "**/*" }, mode), "deny", mode);
    assert.equal(eff("glob", { path: "secrets", pattern: "*.txt" }, mode), "deny", mode);
    assert.equal(eff("glob", { path: ".", pattern: "**/*.js" }, mode), "allow", mode);
  }
});
