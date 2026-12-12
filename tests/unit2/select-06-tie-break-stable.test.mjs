import { test } from "node:test";
import assert from "node:assert/strict";
import { selectAutoModel } from "../../coding-agent/src/services/providers.js";
const pv = (providerId, models) => ({ providerId, models });
const mm = (id, extra = {}) => ({ id, vision: false, toolCall: false, context: 0, ...extra });
const win = (r) => (r ? r.encodedId : null);

test("equal context: earliest allowed wins (stable tie-break), reversing order flips winner", () => {
  const providers = [pv("a", [mm("m", { context: 100 })]), pv("b", [mm("m", { context: 100 })])];
  assert.equal(win(selectAutoModel({ providers, allowed: ["b/m", "a/m"] })), "b/m");
  assert.equal(win(selectAutoModel({ providers, allowed: ["a/m", "b/m"] })), "a/m");
});
