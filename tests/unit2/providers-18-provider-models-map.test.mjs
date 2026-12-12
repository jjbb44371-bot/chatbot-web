import { test } from "node:test";
import assert from "node:assert/strict";
import { providerModels } from "../../coding-agent/src/services/providers.js";

test("providerModels map: vision/toolCall/context/label; toolCall requires === true; missing id dropped", () => {
  const out = providerModels({ models: {
    a: { id: "visiony", name: "Visiony", modalities: { input: ["text", "image"], output: ["text"] }, tool_call: true, limit: { context: 128000 } },
    b: { id: "texty", modalities: { input: ["text"], output: ["text"] }, tool_call: 1, limit: { context: "64000" } },
    c: { name: "No Id Model", modalities: { input: ["image"], output: ["text"] } },
    d: { id: "plain", name: "", modalities: {}, limit: {} },
  }});
  assert.deepEqual(out, [
    { id: "visiony", label: "Visiony", vision: true, toolCall: true, context: 128000 },
    { id: "texty", label: "texty", vision: false, toolCall: false, context: 64000 },
    { id: "plain", label: "plain", vision: false, toolCall: false, context: 0 },
  ]);
  assert.deepEqual(providerModels(null), []);
  assert.deepEqual(providerModels({}), []);
});
