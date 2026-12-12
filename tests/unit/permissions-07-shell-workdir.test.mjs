import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluatePermission } from "../../coding-agent/src/agent/permissions.js";

const ctx = (mode) => ({ mode, profile: "build", workspaceRoot: "/workspace/project" });

test("shell workdir outside workspace denied in every mode (even accept)", () => {
  for (const mode of ["ask", "auto", "accept"]) {
    assert.equal(evaluatePermission("shell", { command: "ls", workdir: "/etc" }, ctx(mode)).effect, "deny");
    assert.equal(evaluatePermission("shell", { command: "ls", workdir: "../outside" }, ctx(mode)).effect, "deny");
    assert.equal(evaluatePermission("shell", { command: "pwd", workdir: "/workspace/other" }, ctx(mode)).effect, "deny");
  }
});

test("shell workdir inside workspace is not denied for the workdir itself", () => {
  // 'ls' is allowlisted in auto, so an inside workdir should allow there
  assert.equal(evaluatePermission("shell", { command: "ls", workdir: "sub/dir" }, ctx("auto")).effect, "allow");
  assert.equal(evaluatePermission("shell", { command: "ls", workdir: "/workspace/project/sub" }, ctx("auto")).effect, "allow");
  assert.equal(evaluatePermission("shell", { command: "ls", workdir: "." }, ctx("accept")).effect, "allow");
});
