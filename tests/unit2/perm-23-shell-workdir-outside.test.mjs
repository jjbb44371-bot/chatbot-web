import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluatePermission } from "../../coding-agent/src/agent/permissions.js";
const ctx = (mode, profile = "build") => ({ mode, profile, workspaceRoot: "/workspace/project" });
const eff = (tool, args, mode, profile) => evaluatePermission(tool, args, ctx(mode, profile)).effect;

test("shell with workdir outside workspace -> deny even in accept; inside workdir fine", () => {
  for (const mode of ["ask", "auto", "accept"]) {
    assert.equal(eff("shell", { command: "npm test", workdir: "/etc" }, mode), "deny", mode);
    assert.equal(eff("shell", { command: "npm test", workdir: "../outside" }, mode), "deny", mode);
  }
  assert.equal(eff("shell", { command: "npm test", workdir: "src" }, "auto"), "allow");
  assert.equal(eff("shell", { command: "npm test", workdir: "." }, "auto"), "allow");
});
