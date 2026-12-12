import { test } from "node:test";
import assert from "node:assert/strict";
import { selectAutoModel } from "../../coding-agent/src/services/providers.js";
const pv = (providerId, models) => ({ providerId, models });
const mm = (id, extra = {}) => ({ id, vision: false, toolCall: false, context: 0, ...extra });
const win = (r) => (r ? r.encodedId : null);

test("providers empty/missing/not-array -> null", () => {
  assert.equal(selectAutoModel({ providers: [], allowed: ["p1/m"] }), null);
  assert.equal(selectAutoModel({ allowed: ["p1/m"] }), null);
  assert.equal(selectAutoModel({ providers: "nope", allowed: ["p1/m"] }), null);
});
