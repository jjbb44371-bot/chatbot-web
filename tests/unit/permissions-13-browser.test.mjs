import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluatePermission } from "../../coding-agent/src/agent/permissions.js";

const ctx = (mode) => ({ mode, profile: "build", workspaceRoot: "/workspace/project" });

test("browser_open/browser_act: ask in ask/auto, allow in accept", () => {
  for (const tool of ["browser_open", "browser_act"]) {
    const args = { url: "https://example.com", action: "click" };
    assert.equal(evaluatePermission(tool, args, ctx("ask")).effect, "ask", tool);
    assert.equal(evaluatePermission(tool, args, ctx("auto")).effect, "ask", tool);
    assert.equal(evaluatePermission(tool, args, ctx("accept")).effect, "allow", tool);
  }
});

test("browser_snapshot/screenshot/close: ask only in ask mode, allow in auto/accept", () => {
  for (const tool of ["browser_snapshot", "browser_screenshot", "browser_close"]) {
    assert.equal(evaluatePermission(tool, { pageId: "p1" }, ctx("ask")).effect, "ask", tool);
    assert.equal(evaluatePermission(tool, { pageId: "p1" }, ctx("auto")).effect, "allow", tool);
    assert.equal(evaluatePermission(tool, { pageId: "p1" }, ctx("accept")).effect, "allow", tool);
  }
});

test("browser_open resource prefers url then action", () => {
  const r = evaluatePermission("browser_open", { url: "https://e.test/x" }, ctx("accept"));
  assert.equal(r.resource, "https://e.test/x");
});
