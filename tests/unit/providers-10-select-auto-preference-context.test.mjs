import { test } from "node:test";
import assert from "node:assert/strict";
import { selectAutoModel } from "../../coding-agent/src/services/providers.js";

test("nvidia minimax preferred model beats a larger-context candidate", () => {
  const providers = [
    { providerId: "nvidia", models: [
      { id: "minimaxai/minimax-m3.1-flash", vision: true, toolCall: true, context: 1000 },
      { id: "huge-other", vision: true, toolCall: true, context: 999999 },
    ]},
  ];
  const r = selectAutoModel({ providers, allowed: ["nvidia/huge-other", "nvidia/minimaxai/minimax-m3.1-flash"] });
  assert.equal(r.encodedId, "nvidia/minimaxai/minimax-m3.1-flash");
});

test("context tie-break: larger context wins among non-preferred", () => {
  const providers = [{ providerId: "p1", models: [
    { id: "small", context: 1000 },
    { id: "large", context: 200000 },
    { id: "mid", context: 50000 },
  ]}];
  const r = selectAutoModel({ providers, allowed: ["p1/small", "p1/large", "p1/mid"] });
  assert.equal(r.modelId, "large");
});

test("equal context keeps the earlier allowed order (stable)", () => {
  const providers = [{ providerId: "p1", models: [
    { id: "first", context: 1000 },
    { id: "second", context: 1000 },
  ]}];
  const r = selectAutoModel({ providers, allowed: ["p1/first", "p1/second"] });
  assert.equal(r.modelId, "first");
});
