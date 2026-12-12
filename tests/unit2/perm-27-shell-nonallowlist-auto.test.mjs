import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluatePermission } from "../../coding-agent/src/agent/permissions.js";
const ctx = (mode, profile = "build") => ({ mode, profile, workspaceRoot: "/workspace/project" });
const eff = (tool, args, mode, profile) => evaluatePermission(tool, args, ctx(mode, profile)).effect;

test("non-allowlisted shell: auto -> ask, ask -> ask, accept -> allow; near-miss prefix not allowed", () => {
  for (const command of ["npm install", "echo hello", "npm testx", "git commit -m x"]) {
    assert.equal(eff("shell", { command }, "auto"), "ask", command);
    assert.equal(eff("shell", { command }, "accept"), "allow", command);
  }
  // even an allowlisted check command still asks in ask mode
  assert.equal(eff("shell", { command: "npm test" }, "ask"), "ask");
  assert.equal(eff("shell", { command: "npm test" }, "accept"), "allow");
});
