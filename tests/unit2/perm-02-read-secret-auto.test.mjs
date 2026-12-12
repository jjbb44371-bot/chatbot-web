import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluatePermission } from "../../coding-agent/src/agent/permissions.js";
const ctx = (mode, profile = "build") => ({ mode, profile, workspaceRoot: "/workspace/project" });
const eff = (tool, args, mode, profile) => evaluatePermission(tool, args, ctx(mode, profile)).effect;

test("read secret denied in mode auto (.env, nested, keys)", () => {
  for (const p of [".env", ".env.local", "config/.env.production", "secrets/token.txt", "id_rsa", "id_ed25519", "credentials.json"])
    assert.equal(eff("read", { path: p }, "auto"), "deny", p);
  // .env.example is the documented exception
  assert.equal(eff("read", { path: ".env.example" }, "auto"), "allow");
  assert.equal(eff("read", { path: "src/index.js" }, "auto"), "allow");
});
