import { test } from "node:test";
import assert from "node:assert/strict";
import { providerModels } from "../../coding-agent/src/services/providers.js";

test("providerModels drops non-text output modality", () => {
  const out = providerModels({ models: {
    a: { id: "chat-1", modalities: { input: ["text"], output: ["text"] } },
    b: { id: "img-gen", modalities: { input: ["text"], output: ["image"] } },
    c: { id: "no-modality" },
  }});
  assert.deepEqual(out.map((m) => m.id), ["chat-1", "no-modality"]);
});

test("providerModels drops chat-skip ids and names (embed/rerank/guard...)", () => {
  const out = providerModels({ models: {
    a: { id: "text-embedding-3-small" },
    b: { id: "my-reranker-v2" },
    c: { id: "fine-model", name: "Safety Guard v2" },
    d: { id: "fine-model-2" },
  }});
  assert.deepEqual(out.map((m) => m.id), ["fine-model-2"]);
});

test("providerModels drops entries without id and tolerates missing models", () => {
  assert.deepEqual(providerModels({ models: { x: { name: "no id" }, y: {} } }), []);
  assert.deepEqual(providerModels({}), []);
  assert.deepEqual(providerModels(null), []);
  assert.deepEqual(providerModels(undefined), []);
});
