import { test } from "node:test";
import assert from "node:assert/strict";
import { selectAutoModel } from "../../coding-agent/src/services/providers.js";
const pv = (providerId, models) => ({ providerId, models });
const mm = (id, extra = {}) => ({ id, vision: false, toolCall: false, context: 0, ...extra });
const win = (r) => (r ? r.encodedId : null);

test("unresolvable candidates are skipped; only-unresolvable -> null", () => {
  const providers = [pv("other", [mm("m", { context: 5 })])];
  assert.equal(win(selectAutoModel({ providers, allowed: ["nope/x", "other/m"] })), "other/m");
  assert.equal(selectAutoModel({ providers, allowed: ["nope/x", "alsono/y"] }), null);
  assert.equal(win(selectAutoModel({ providers, allowed: ["", "other/m"] })), "other/m");
});
