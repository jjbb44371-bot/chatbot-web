import { test } from "node:test";
import assert from "node:assert/strict";
import { selectAutoModel } from "../../coding-agent/src/services/providers.js";
const pv = (providerId, models) => ({ providerId, models });
const mm = (id, extra = {}) => ({ id, vision: false, toolCall: false, context: 0, ...extra });
const win = (r) => (r ? r.encodedId : null);

test("bare NVIDIA ids resolve against the nvidia provider", () => {
  const providers = [pv("nvidia", [mm("minimaxai/minimax-m3.1-flash", { context: 1000 }), mm("bare-model", { context: 5000 })])];
  const r = selectAutoModel({ providers, allowed: ["minimaxai/minimax-m3.1-flash"] });
  assert.equal(win(r), "nvidia/minimaxai/minimax-m3.1-flash");
  assert.equal(r.modelId, "minimaxai/minimax-m3.1-flash");
  assert.equal(win(selectAutoModel({ providers, allowed: ["bare-model"] })), "nvidia/bare-model");
});
