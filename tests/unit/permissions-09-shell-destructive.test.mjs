import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluatePermission } from "../../coding-agent/src/agent/permissions.js";

const ctx = (mode) => ({ mode, profile: "build", workspaceRoot: "/workspace/project" });

test("destructive in-workspace commands: ask in ask/auto, allow only in accept (not hard-denied)", () => {
  for (const cmd of ["rm file.txt", "rm -r build", "find . -name '*.log' -delete", "shred secret-data.txt"]) {
    assert.equal(evaluatePermission("shell", { command: cmd }, ctx("ask")).effect, "ask", cmd);
    assert.equal(evaluatePermission("shell", { command: cmd }, ctx("auto")).effect, "ask", cmd);
    assert.equal(evaluatePermission("shell", { command: cmd }, ctx("accept")).effect, "allow", cmd);
  }
});

test("destructive decision is an ask with a reason, never a deny", () => {
  const r = evaluatePermission("shell", { command: "rm notes.txt" }, ctx("auto"));
  assert.equal(r.effect, "ask");
  assert.ok(typeof r.reason === "string" && r.reason.length > 0);
});

test("plain rm inside workspace does not trip hard-deny system patterns", () => {
  for (const mode of ["ask", "auto", "accept"])
    assert.notEqual(evaluatePermission("shell", { command: "rm ./tmp/out.txt" }, ctx(mode)).effect, "deny");
});
