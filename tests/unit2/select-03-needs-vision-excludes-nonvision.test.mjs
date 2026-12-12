import { test } from "node:test";
import assert from "node:assert/strict";
import { selectAutoModel } from "../../coding-agent/src/services/providers.js";
const pv = (providerId, models) => ({ providerId, models });
const mm = (id, extra = {}) => ({ id, vision: false, toolCall: false, context: 0, ...extra });
const win = (r) => (r ? r.encodedId : null);

test("needsVision: non-vision candidates are excluded even when first and huge", () => {
  const providers = [pv("p1", [mm("huge/text", { context: 1000000 }), mm("tiny/vision", { vision: true, context: 1 })])];
  const r = selectAutoModel({ providers, allowed: ["p1/huge/text", "p1/tiny/vision"], needsVision: true });
  assert.equal(win(r), "p1/tiny/vision");
});
