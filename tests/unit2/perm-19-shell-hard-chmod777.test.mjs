import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluatePermission } from "../../coding-agent/src/agent/permissions.js";
const ctx = (mode, profile = "build") => ({ mode, profile, workspaceRoot: "/workspace/project" });
const eff = (tool, args, mode, profile) => evaluatePermission(tool, args, ctx(mode, profile)).effect;

test("hard-deny shell commands denied even in accept mode", () => {
  const cmds = [
    "chmod 777 file.txt",
    "chmod -R 777 dist",
  ];
  for (const command of cmds)
    for (const mode of ["ask", "auto", "accept"])
      assert.equal(eff("shell", { command }, mode), "deny", mode + " :: " + command);
});
