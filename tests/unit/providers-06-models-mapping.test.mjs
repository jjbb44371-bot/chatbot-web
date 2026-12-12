import { test } from "node:test";
import assert from "node:assert/strict";
import { providerModels } from "../../coding-agent/src/services/providers.js";

test("providerModels maps label/vision/toolCall/context", () => {
  const [m] = providerModels({ models: {
    a: { id: "vision-chat", name: "Vision Chat", modalities: { input: ["text", "image"], output: ["text"] }, tool_call: true, limit: { context: 256000 } },
  }});
  assert.deepEqual(m, { id: "vision-chat", label: "Vision Chat", vision: true, toolCall: true, context: 256000 });
});

test("providerModels defaults: label=id, vision/toolCall false, context 0", () => {
  const [m] = providerModels({ models: { a: { id: "plain-model" } } });
  assert.deepEqual(m, { id: "plain-model", label: "plain-model", vision: false, toolCall: false, context: 0 });
});

test("providerModels: tool_call truthy-but-not-true does not count", () => {
  const [m] = providerModels({ models: { a: { id: "x1", tool_call: "yes" } } });
  assert.equal(m.toolCall, false);
});
