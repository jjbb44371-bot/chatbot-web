import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluatePermission } from "../../coding-agent/src/agent/permissions.js";

const ctx = (mode) => ({ mode, profile: "build", workspaceRoot: "/workspace/project" });
const MODES = ["ask", "auto", "accept"];

test("read: secret paths denied in every mode (.env, nested secrets, id_rsa)", () => {
  for (const mode of MODES) {
    for (const p of [".env", ".env.local", "config/.env.production", "secrets/token.txt", "id_rsa", "credentials.json"]) {
      assert.equal(evaluatePermission("read", { path: p }, ctx(mode)).effect, "deny", `${mode} ${p}`);
    }
  }
});

test("read: .env.example is not secret -> allowed inside workspace", () => {
  for (const mode of MODES)
    assert.equal(evaluatePermission("read", { path: ".env.example" }, ctx(mode)).effect, "allow");
});

test("read: inside workspace allowed in every mode", () => {
  for (const mode of MODES)
    assert.equal(evaluatePermission("read", { path: "src/index.js" }, ctx(mode)).effect, "allow");
});

test("read: outside workspace -> ask in ask/auto, allow in accept", () => {
  assert.equal(evaluatePermission("read", { path: "/etc/passwd" }, ctx("ask")).effect, "ask");
  assert.equal(evaluatePermission("read", { path: "/etc/passwd" }, ctx("auto")).effect, "ask");
  assert.equal(evaluatePermission("read", { path: "/etc/passwd" }, ctx("accept")).effect, "allow");
  assert.equal(evaluatePermission("read", { path: "../outside.txt" }, ctx("auto")).effect, "ask");
  assert.equal(evaluatePermission("read", { path: "../outside.txt" }, ctx("accept")).effect, "allow");
});
