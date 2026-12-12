import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluatePermission } from "../../coding-agent/src/agent/permissions.js";

const ctx = (mode) => ({ mode, profile: "build", workspaceRoot: "/workspace/project" });
const patchFor = (p, kind = "Add") => `*** Begin Patch\n*** ${kind} File: ${p}\n+content\n*** End Patch`;

test("patch: missing/empty/malformed format denied in every mode", () => {
  for (const mode of ["ask", "auto", "accept"]) {
    assert.equal(evaluatePermission("patch", { patch: "" }, ctx(mode)).effect, "deny");
    assert.equal(evaluatePermission("patch", { patch: "just some text" }, ctx(mode)).effect, "deny");
    assert.equal(evaluatePermission("patch", {}, ctx(mode)).effect, "deny");
  }
});

test("patch: touching a secret file denied in every mode", () => {
  for (const mode of ["ask", "auto", "accept"])
    assert.equal(evaluatePermission("patch", { patch: patchFor(".env", "Update") }, ctx(mode)).effect, "deny");
});

test("patch: target outside workspace denied even in accept mode", () => {
  for (const mode of ["ask", "auto", "accept"]) {
    assert.equal(evaluatePermission("patch", { patch: patchFor("../escape.txt") }, ctx(mode)).effect, "deny");
    assert.equal(evaluatePermission("patch", { patch: patchFor("/etc/cron.d/x") }, ctx(mode)).effect, "deny");
  }
});

test("patch: inside workspace -> ask in ask mode, allow in auto/accept; resource lists targets", () => {
  const p = "*** Begin Patch\n*** Add File: a.txt\n+x\n*** Update File: src/b.js\n@@\n y\n*** End Patch";
  assert.equal(evaluatePermission("patch", { patch: p }, ctx("ask")).effect, "ask");
  const r = evaluatePermission("patch", { patch: p }, ctx("auto"));
  assert.equal(r.effect, "allow");
  assert.equal(r.resource, "a.txt, src/b.js");
  assert.equal(evaluatePermission("patch", { patch: p }, ctx("accept")).effect, "allow");
});
