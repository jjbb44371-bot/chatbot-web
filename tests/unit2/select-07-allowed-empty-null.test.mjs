import { test } from "node:test";
import assert from "node:assert/strict";
import { selectAutoModel } from "../../coding-agent/src/services/providers.js";
const pv = (providerId, models) => ({ providerId, models });
const mm = (id, extra = {}) => ({ id, vision: false, toolCall: false, context: 0, ...extra });
const win = (r) => (r ? r.encodedId : null);

test("allowed empty/null/missing -> null", () => {
  const providers = [pv("p1", [mm("m")])];
  assert.equal(selectAutoModel({ providers, allowed: [] }), null);
  assert.equal(selectAutoModel({ providers, allowed: new Set() }), null);
  assert.equal(selectAutoModel({ providers, allowed: null }), null);
  assert.equal(selectAutoModel({ providers }), null);
  assert.equal(selectAutoModel(), null);
});
