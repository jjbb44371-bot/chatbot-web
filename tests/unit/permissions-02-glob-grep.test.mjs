import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluatePermission } from "../../coding-agent/src/agent/permissions.js";

const ctx = (mode) => ({ mode, profile: "build", workspaceRoot: "/workspace/project" });
const MODES = ["ask", "auto", "accept"];

test("glob: secret target denied in every mode; inside allowed; resource is the pattern", () => {
  for (const mode of MODES)
    assert.equal(evaluatePermission("glob", { pattern: "**/*", path: ".env" }, ctx(mode)).effect, "deny");
  const r = evaluatePermission("glob", { pattern: "**/*.js" }, ctx("ask"));
  assert.equal(r.effect, "allow");
  assert.equal(r.resource, "**/*.js");
});

test("glob: outside path -> ask in ask/auto, allow in accept", () => {
  assert.equal(evaluatePermission("glob", { pattern: "*", path: "/tmp" }, ctx("ask")).effect, "ask");
  assert.equal(evaluatePermission("glob", { pattern: "*", path: "/tmp" }, ctx("auto")).effect, "ask");
  assert.equal(evaluatePermission("glob", { pattern: "*", path: "/tmp" }, ctx("accept")).effect, "allow");
});

test("grep: secret target denied in every mode; inside allowed; resource is the pattern", () => {
  for (const mode of MODES)
    assert.equal(evaluatePermission("grep", { pattern: "x", path: "secrets" }, ctx(mode)).effect, "deny");
  const r = evaluatePermission("grep", { pattern: "TODO" }, ctx("auto"));
  assert.equal(r.effect, "allow");
  assert.equal(r.resource, "TODO");
});

test("grep: outside path -> ask in ask/auto, allow in accept", () => {
  assert.equal(evaluatePermission("grep", { pattern: "x", path: "../elsewhere" }, ctx("ask")).effect, "ask");
  assert.equal(evaluatePermission("grep", { pattern: "x", path: "../elsewhere" }, ctx("auto")).effect, "ask");
  assert.equal(evaluatePermission("grep", { pattern: "x", path: "../elsewhere" }, ctx("accept")).effect, "allow");
});
