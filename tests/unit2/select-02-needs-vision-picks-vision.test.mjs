import { test } from "node:test";
import assert from "node:assert/strict";
import { selectAutoModel } from "../../coding-agent/src/services/providers.js";
const pv = (providerId, models) => ({ providerId, models });
const mm = (id, extra = {}) => ({ id, vision: false, toolCall: false, context: 0, ...extra });
const win = (r) => (r ? r.encodedId : null);

test("needsVision picks the vision candidate", () => {
  const providers = [pv("p1", [mm("plain", { context: 500000 }), mm("seer", { vision: true, context: 1000 })])];
  assert.equal(win(selectAutoModel({ providers, allowed: ["p1/plain", "p1/seer"], needsVision: true })), "p1/seer");
  assert.equal(win(selectAutoModel({ providers, allowed: ["p1/plain", "p1/seer"] })), "p1/plain");
});
