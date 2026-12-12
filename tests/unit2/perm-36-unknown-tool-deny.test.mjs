import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluatePermission } from "../../coding-agent/src/agent/permissions.js";
const ctx = (mode, profile = "build") => ({ mode, profile, workspaceRoot: "/workspace/project" });
const eff = (tool, args, mode, profile) => evaluatePermission(tool, args, ctx(mode, profile)).effect;

test("unknown/unsupported tool names are denied; websearch/webfetch allowed", () => {
  assert.equal(eff("frobnicate", {}, "accept"), "deny");
  assert.equal(eff("generate_image", { prompt: "cat" }, "accept"), "deny");
  assert.equal(eff("websearch", { query: "node news" }, "ask"), "allow");
  assert.equal(eff("webfetch", { url: "https://example.com" }, "ask"), "allow");
  assert.equal(eff("shell_status", { jobId: "j1" }, "ask"), "allow");
});
