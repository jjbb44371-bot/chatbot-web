import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluatePermission } from "../../coding-agent/src/agent/permissions.js";
const ctx = (mode, profile = "build") => ({ mode, profile, workspaceRoot: "/workspace/project" });
const eff = (tool, args, mode, profile) => evaluatePermission(tool, args, ctx(mode, profile)).effect;

test("read outside workspace: ask/auto -> ask, accept -> allow", () => {
  for (const p of ["/etc/passwd", "../outside.txt", "/workspace/other/file.txt"]) {
    assert.equal(eff("read", { path: p }, "ask"), "ask", p);
    assert.equal(eff("read", { path: p }, "auto"), "ask", p);
    assert.equal(eff("read", { path: p }, "accept"), "allow", p);
  }
  const r = evaluatePermission("read", { path: "/etc/passwd" }, ctx("auto"));
  assert.match(r.reason || "", /ngoài workspace/);
});
