import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluatePermission } from "../../coding-agent/src/agent/permissions.js";

const ctx = (mode, profile = "build") => ({ mode, profile, workspaceRoot: "/workspace/project" });

test("execute by profile: explore/plan sessions denied outright", () => {
  for (const profile of ["explore", "plan"])
    for (const mode of ["ask", "auto", "accept"])
      assert.equal(evaluatePermission("execute", { code: "1+1" }, ctx(mode, profile)).effect, "deny", `${profile}/${mode}`);
});

test("execute in build: ask in ask mode, allow in auto/accept", () => {
  assert.equal(evaluatePermission("execute", { code: "console.log(1)" }, ctx("ask")).effect, "ask");
  assert.equal(evaluatePermission("execute", { code: "console.log(1)" }, ctx("auto")).effect, "allow");
  assert.equal(evaluatePermission("execute", { code: "console.log(1)" }, ctx("accept")).effect, "allow");
});

test("execute with missing/blank code denied in build", () => {
  assert.equal(evaluatePermission("execute", { code: "" }, ctx("accept")).effect, "deny");
  assert.equal(evaluatePermission("execute", { code: "   " }, ctx("auto")).effect, "deny");
  assert.equal(evaluatePermission("execute", {}, ctx("accept")).effect, "deny");
});
