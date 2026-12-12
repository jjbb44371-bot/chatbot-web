import { test } from "node:test";
import assert from "node:assert/strict";
import { selectAutoModel } from "../../coding-agent/src/services/providers.js";
const pv = (providerId, models) => ({ providerId, models });
const mm = (id, extra = {}) => ({ id, vision: false, toolCall: false, context: 0, ...extra });
const win = (r) => (r ? r.encodedId : null);

test("needsVision+needsTools combined: vision filter first, then toolCall among vision pool", () => {
  const providers = [pv("p1", [
    mm("vision-only", { vision: true, toolCall: false, context: 900000 }),
    mm("tool-only", { vision: false, toolCall: true, context: 900000 }),
    mm("vision-tool", { vision: true, toolCall: true, context: 1000 }),
  ])];
  const r = selectAutoModel({ providers, allowed: ["p1/vision-only", "p1/tool-only", "p1/vision-tool"], needsVision: true, needsTools: true });
  assert.equal(win(r), "p1/vision-tool");
});
