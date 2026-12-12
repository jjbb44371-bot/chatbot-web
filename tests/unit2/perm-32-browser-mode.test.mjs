import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluatePermission } from "../../coding-agent/src/agent/permissions.js";
const ctx = (mode, profile = "build") => ({ mode, profile, workspaceRoot: "/workspace/project" });
const eff = (tool, args, mode, profile) => evaluatePermission(tool, args, ctx(mode, profile)).effect;

test("browser_open/act ask unless accept; snapshot/screenshot/close ask only in ask mode", () => {
  assert.equal(eff("browser_open", { url: "https://example.com" }, "ask"), "ask");
  assert.equal(eff("browser_open", { url: "https://example.com" }, "auto"), "ask");
  assert.equal(eff("browser_open", { url: "https://example.com" }, "accept"), "allow");
  assert.equal(eff("browser_act", { action: "click" }, "auto"), "ask");
  assert.equal(eff("browser_act", { action: "click" }, "accept"), "allow");
  for (const t of ["browser_snapshot", "browser_screenshot", "browser_close"]) {
    assert.equal(eff(t, { pageId: "p1" }, "ask"), "ask", t);
    assert.equal(eff(t, { pageId: "p1" }, "auto"), "allow", t);
    assert.equal(eff(t, { pageId: "p1" }, "accept"), "allow", t);
  }
});
