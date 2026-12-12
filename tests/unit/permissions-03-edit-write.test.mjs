import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluatePermission } from "../../coding-agent/src/agent/permissions.js";

const ctx = (mode) => ({ mode, profile: "build", workspaceRoot: "/workspace/project" });

test("edit: ask mode asks, auto/accept allow (inside workspace)", () => {
  const args = { path: "src/a.js", oldText: "x", newText: "y" };
  assert.equal(evaluatePermission("edit", args, ctx("ask")).effect, "ask");
  assert.equal(evaluatePermission("edit", args, ctx("auto")).effect, "allow");
  assert.equal(evaluatePermission("edit", args, ctx("accept")).effect, "allow");
});

test("write: ask mode asks, auto/accept allow (inside workspace)", () => {
  const args = { path: "src/new.js", content: "hi" };
  assert.equal(evaluatePermission("write", args, ctx("ask")).effect, "ask");
  assert.equal(evaluatePermission("write", args, ctx("auto")).effect, "allow");
  assert.equal(evaluatePermission("write", args, ctx("accept")).effect, "allow");
});

test("edit/write on secret paths denied in every mode", () => {
  for (const mode of ["ask", "auto", "accept"]) {
    assert.equal(evaluatePermission("edit", { path: ".env" }, ctx(mode)).effect, "deny");
    assert.equal(evaluatePermission("write", { path: "secrets/key.txt" }, ctx(mode)).effect, "deny");
    assert.equal(evaluatePermission("write", { path: "id_ed25519" }, ctx(mode)).effect, "deny");
  }
});
