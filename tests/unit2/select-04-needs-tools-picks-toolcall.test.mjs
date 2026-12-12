import { test } from "node:test";
import assert from "node:assert/strict";
import { selectAutoModel } from "../../coding-agent/src/services/providers.js";
const pv = (providerId, models) => ({ providerId, models });
const mm = (id, extra = {}) => ({ id, vision: false, toolCall: false, context: 0, ...extra });
const win = (r) => (r ? r.encodedId : null);

test("needsTools picks the toolCall candidate over a larger-context plain model", () => {
  const providers = [pv("p1", [mm("plain", { context: 900000 }), mm("agent", { toolCall: true, context: 2000 })])];
  assert.equal(win(selectAutoModel({ providers, allowed: ["p1/plain", "p1/agent"], needsTools: true })), "p1/agent");
});
