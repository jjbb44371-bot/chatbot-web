import { test } from "node:test";
import assert from "node:assert/strict";
import { selectAutoModel } from "../../coding-agent/src/services/providers.js";
const pv = (providerId, models) => ({ providerId, models });
const mm = (id, extra = {}) => ({ id, vision: false, toolCall: false, context: 0, ...extra });
const win = (r) => (r ? r.encodedId : null);

test("needsTools: a weak (tiny-context) toolCall model still beats huge non-tool models", () => {
  const providers = [pv("p1", [mm("huge", { context: 1000000 }), mm("weak-tool", { toolCall: true, context: 1 })])];
  assert.equal(win(selectAutoModel({ providers, allowed: ["p1/huge", "p1/weak-tool"], needsTools: true })), "p1/weak-tool");
});
