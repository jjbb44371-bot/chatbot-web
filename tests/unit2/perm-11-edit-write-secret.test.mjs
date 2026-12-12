import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluatePermission } from "../../coding-agent/src/agent/permissions.js";
const ctx = (mode, profile = "build") => ({ mode, profile, workspaceRoot: "/workspace/project" });
const eff = (tool, args, mode, profile) => evaluatePermission(tool, args, ctx(mode, profile)).effect;

test("edit/write on secret paths denied in every mode", () => {
  for (const mode of ["ask", "auto", "accept"]) {
    assert.equal(eff("edit", { path: ".env", oldText: "a", newText: "b" }, mode), "deny", mode);
    assert.equal(eff("write", { path: "secrets/key.txt", content: "x" }, mode), "deny", mode);
    assert.equal(eff("write", { path: "id_rsa", content: "x" }, mode), "deny", mode);
  }
});
