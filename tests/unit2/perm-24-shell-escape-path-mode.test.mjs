import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluatePermission } from "../../coding-agent/src/agent/permissions.js";
const ctx = (mode, profile = "build") => ({ mode, profile, workspaceRoot: "/workspace/project" });
const eff = (tool, args, mode, profile) => evaluatePermission(tool, args, ctx(mode, profile)).effect;

test("shell escape-path (absolute outside / ../): ask/auto -> ask (even allowlisted cat), accept -> allow", () => {
  assert.equal(eff("shell", { command: "cat /etc/hostname" }, "auto"), "ask");
  assert.equal(eff("shell", { command: "cat /etc/hostname" }, "ask"), "ask");
  assert.equal(eff("shell", { command: "cat /etc/hostname" }, "accept"), "allow");
  assert.equal(eff("shell", { command: "cat ../outside.txt" }, "auto"), "ask");
  assert.equal(eff("shell", { command: "cat ../outside.txt" }, "accept"), "allow");
  const r = evaluatePermission("shell", { command: "cat /etc/hostname" }, ctx("auto"));
  assert.match(r.reason || "", /ngoài workspace/);
});
