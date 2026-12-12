import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluatePermission } from "../../coding-agent/src/agent/permissions.js";

const ctx = (mode) => ({ mode, profile: "build", workspaceRoot: "/workspace/project" });

test("auto mode: allowlisted check commands run without asking", () => {
  for (const cmd of [
    "npm test", "npm test -- --watch", "npm run check", "npm run build", "npm run lint",
    "node --check src/server.js", "node --test tests/unit/", "git status", "git status --short",
    "git diff", "git log -3", "git show HEAD", "ls -la", "pwd", "cat package.json",
  ]) assert.equal(evaluatePermission("shell", { command: cmd }, ctx("auto")).effect, "allow", cmd);
});

test("auto mode: non-allowlisted commands ask", () => {
  for (const cmd of ["echo hello", "python3 script.py", "npm install left-pad", "touch new-file.txt"])
    assert.equal(evaluatePermission("shell", { command: cmd }, ctx("auto")).effect, "ask", cmd);
});

test("ask mode: even allowlisted commands ask", () => {
  assert.equal(evaluatePermission("shell", { command: "npm test" }, ctx("ask")).effect, "ask");
  assert.equal(evaluatePermission("shell", { command: "ls" }, ctx("ask")).effect, "ask");
});

test("accept mode: any non-hard-denied, non-escaping command allows", () => {
  assert.equal(evaluatePermission("shell", { command: "echo hello" }, ctx("accept")).effect, "allow");
  assert.equal(evaluatePermission("shell", { command: "touch new-file.txt" }, ctx("accept")).effect, "allow");
});
