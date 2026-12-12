import { test } from "node:test";
import assert from "node:assert/strict";
import { selectAutoModel } from "../../coding-agent/src/services/providers.js";
const pv = (providerId, models) => ({ providerId, models });
const mm = (id, extra = {}) => ({ id, vision: false, toolCall: false, context: 0, ...extra });
const win = (r) => (r ? r.encodedId : null);

test("preferred nvidia/minimax wins over a much larger-context model", () => {
  const providers = [pv("nvidia", [mm("minimaxai/minimax-m3.1-flash", { context: 1000 }), mm("other/big", { context: 999999 })])];
  const r = selectAutoModel({ providers, allowed: ["nvidia/other/big", "nvidia/minimaxai/minimax-m3.1-flash"] });
  assert.equal(win(r), "nvidia/minimaxai/minimax-m3.1-flash");
  assert.equal(r.provider.providerId, "nvidia");
});
