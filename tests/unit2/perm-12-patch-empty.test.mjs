import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluatePermission } from "../../coding-agent/src/agent/permissions.js";
const ctx = (mode, profile = "build") => ({ mode, profile, workspaceRoot: "/workspace/project" });
const eff = (tool, args, mode, profile) => evaluatePermission(tool, args, ctx(mode, profile)).effect;

test("patch empty / missing patch arg -> deny", () => {
  for (const mode of ["ask", "auto", "accept"]) {
    assert.equal(eff("patch", { patch: "" }, mode), "deny", mode);
    assert.equal(eff("patch", {}, mode), "deny", mode);
    assert.equal(eff("patch", { patch: "   \n  " }, mode), "deny", mode);
  }
});
