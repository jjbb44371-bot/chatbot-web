import { test } from "node:test";
import assert from "node:assert/strict";
import { selectAutoModel } from "../../coding-agent/src/services/providers.js";
const pv = (providerId, models) => ({ providerId, models });
const mm = (id, extra = {}) => ({ id, vision: false, toolCall: false, context: 0, ...extra });
const win = (r) => (r ? r.encodedId : null);

test("needsVision/needsTools with no matching candidate falls back to full pool (largest context)", () => {
  const providers = [pv("p1", [mm("small", { context: 10 }), mm("large", { context: 10000 })])];
  assert.equal(win(selectAutoModel({ providers, allowed: ["p1/small", "p1/large"], needsVision: true })), "p1/large");
  assert.equal(win(selectAutoModel({ providers, allowed: ["p1/small", "p1/large"], needsTools: true })), "p1/large");
});
