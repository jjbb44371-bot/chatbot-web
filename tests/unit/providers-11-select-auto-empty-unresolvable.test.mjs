import { test } from "node:test";
import assert from "node:assert/strict";
import { selectAutoModel } from "../../coding-agent/src/services/providers.js";

test("empty providers or empty allowed -> null", () => {
  assert.equal(selectAutoModel({ providers: [], allowed: ["p1/m"] }), null);
  assert.equal(selectAutoModel({ providers: [{ providerId: "p1", models: [] }], allowed: [] }), null);
  assert.equal(selectAutoModel({ providers: [{ providerId: "p1", models: [] }] }), null);
  assert.equal(selectAutoModel({}), null);
  assert.equal(selectAutoModel(), null);
});

test("candidates whose provider cannot be resolved are skipped", () => {
  const providers = [{ providerId: "p1", models: [{ id: "m1", context: 10 }] }];
  assert.equal(selectAutoModel({ providers, allowed: ["nope/m1"] }), null);
  const r = selectAutoModel({ providers, allowed: ["nope/m1", "p1/m1", ""] });
  assert.equal(r.modelId, "m1");
  assert.equal(r.provider.providerId, "p1");
});

test("bare legacy id resolves to nvidia when nvidia is configured", () => {
  const providers = [{ providerId: "nvidia", models: [{ id: "minimaxai/minimax-m3.1-flash", context: 5 }] }];
  const r = selectAutoModel({ providers, allowed: ["minimaxai/minimax-m3.1-flash"] });
  assert.equal(r.provider.providerId, "nvidia");
  assert.equal(r.encodedId, "nvidia/minimaxai/minimax-m3.1-flash");
});

test("allowed may be a Set", () => {
  const providers = [{ providerId: "p1", models: [{ id: "m1", context: 10 }] }];
  const r = selectAutoModel({ providers, allowed: new Set(["p1/m1"]) });
  assert.equal(r.modelId, "m1");
});
