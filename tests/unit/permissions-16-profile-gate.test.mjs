import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluatePermission } from "../../coding-agent/src/agent/permissions.js";

const MUTATING = [
  ["edit", { path: "a.js" }],
  ["write", { path: "a.js" }],
  ["shell", { command: "ls" }],
  ["patch", { patch: "*** Begin Patch\n*** Add File: a.txt\n+x\n*** End Patch" }],
  ["execute", { code: "1" }],
];

test("explore profile denies every mutating tool in every mode", () => {
  for (const mode of ["ask", "auto", "accept"])
    for (const [tool, args] of MUTATING)
      assert.equal(
        evaluatePermission(tool, args, { profile: "explore", mode, workspaceRoot: "/ws" }).effect,
        "deny", `${tool}/${mode}`,
      );
});

test("plan profile denies every mutating tool in every mode", () => {
  for (const mode of ["ask", "auto", "accept"])
    for (const [tool, args] of MUTATING)
      assert.equal(
        evaluatePermission(tool, args, { profile: "plan", mode, workspaceRoot: "/ws" }).effect,
        "deny", `${tool}/${mode}`,
      );
});

test("explore/plan may still read inside the workspace; unknown tools denied for build too", () => {
  for (const profile of ["explore", "plan"])
    assert.equal(evaluatePermission("read", { path: "src/a.js" }, { profile, mode: "ask", workspaceRoot: "/ws" }).effect, "allow");
  assert.equal(evaluatePermission("no_such_tool", {}, { profile: "build", mode: "accept", workspaceRoot: "/ws" }).effect, "deny");
});
