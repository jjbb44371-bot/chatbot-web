import { test } from "node:test";
import assert from "node:assert/strict";
import { selectAutoModel } from "../../coding-agent/src/services/providers.js";

const providers = [
  { providerId: "nvidia", models: [
    { id: "text-only-big", vision: false, toolCall: true, context: 999999 },
    { id: "vision-small", vision: true, toolCall: false, context: 8000 },
  ]},
];

test("needsVision keeps only vision candidates when one exists", () => {
  const r = selectAutoModel({ providers, allowed: ["nvidia/text-only-big", "nvidia/vision-small"], needsVision: true });
  assert.equal(r.modelId, "vision-small");
  assert.equal(r.encodedId, "nvidia/vision-small");
});

test("needsVision with no vision candidate falls back to the full pool", () => {
  const r = selectAutoModel({ providers, allowed: ["nvidia/text-only-big"], needsVision: true });
  assert.equal(r.modelId, "text-only-big");
});

test("without needsVision, larger context wins over the vision model", () => {
  const r = selectAutoModel({ providers, allowed: ["nvidia/vision-small", "nvidia/text-only-big"] });
  assert.equal(r.modelId, "text-only-big");
});
