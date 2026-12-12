import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluatePermission } from "../../coding-agent/src/agent/permissions.js";
const ctx = (mode, profile = "build") => ({ mode, profile, workspaceRoot: "/workspace/project" });
const eff = (tool, args, mode, profile) => evaluatePermission(tool, args, ctx(mode, profile)).effect;

test("shell allowlist prefixes auto-allowed in auto mode", () => {
  const ok = ["npm test", "npm run check", "npm run build", "npm run lint", "node --check src/a.js", "node --test tests/x.test.mjs", "git status", "git diff", "git log --oneline", "git show HEAD", "ls", "ls -la", "pwd", "cat notes.txt"];
  for (const command of ok) assert.equal(eff("shell", { command }, "auto"), "allow", command);
});
