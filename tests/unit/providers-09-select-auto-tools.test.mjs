import { test } from "node:test";
import assert from "node:assert/strict";
import { selectAutoModel } from "../../coding-agent/src/services/providers.js";

const providers = [
  { providerId: "p1", models: [
    { id: "chatty", vision: true, toolCall: false, context: 999999 },
    { id: "agent", vision: true, toolCall: true, context: 1000 },
    { id: "agent-text", vision: false, toolCall: true, context: 500000 },
  ]},
];

test("needsTools filters to toolCall candidates when one exists", () => {
  const r = selectAutoModel({ providers, allowed: ["p1/chatty", "p1/agent"], needsTools: true });
  assert.equal(r.modelId, "agent");
});

test("vision filter applies before tools filter", () => {
  const r = selectAutoModel({ providers, allowed: ["p1/agent-text", "p1/agent", "p1/chatty"], needsVision: true, needsTools: true });
  assert.equal(r.modelId, "agent");
});

test("needsTools with no tool candidate falls back to the pool", () => {
  const r = selectAutoModel({ providers, allowed: ["p1/chatty"], needsTools: true });
  assert.equal(r.modelId, "chatty");
});
