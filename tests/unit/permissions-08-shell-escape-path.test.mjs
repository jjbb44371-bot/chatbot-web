import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluatePermission } from "../../coding-agent/src/agent/permissions.js";

const ctx = (mode) => ({ mode, profile: "build", workspaceRoot: "/workspace/project" });

test("shell escape-path (absolute outside / ../ traversal): ask in ask/auto, allow in accept", () => {
  for (const cmd of ["cat /etc/passwd", "cat ../outside.txt", "ls ../../etc"]) {
    assert.equal(evaluatePermission("shell", { command: cmd }, ctx("ask")).effect, "ask", cmd);
    assert.equal(evaluatePermission("shell", { command: cmd }, ctx("auto")).effect, "ask", cmd);
    assert.equal(evaluatePermission("shell", { command: cmd }, ctx("accept")).effect, "allow", cmd);
  }
});

test("shell absolute path inside the workspace is not an escape", () => {
  // 'cat' prefix is allowlisted in auto; the in-workspace absolute path must not trigger the escape gate
  assert.equal(
    evaluatePermission("shell", { command: "cat /workspace/project/src/a.js" }, ctx("auto")).effect,
    "allow",
  );
  assert.equal(
    evaluatePermission("shell", { command: "cat ./src/a.js" }, ctx("auto")).effect,
    "allow",
  );
});

test("escape-path decision carries the offending token in the reason", () => {
  const r = evaluatePermission("shell", { command: "cat /etc/passwd" }, ctx("auto"));
  assert.equal(r.effect, "ask");
  assert.match(r.reason, /ngoài workspace/);
  assert.match(r.reason, /\/etc\/passwd/);
});
