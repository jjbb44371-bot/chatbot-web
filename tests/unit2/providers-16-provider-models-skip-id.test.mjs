import { test } from "node:test";
import assert from "node:assert/strict";
import { providerModels } from "../../coding-agent/src/services/providers.js";

test("providerModels: CHAT_SKIP_RE on id drops embed/rerank/guard/safety/etc", () => {
  const ids = ["text-embed-3", "reranker-pro", "safety-classifier", "guard-model", "translate-en", "pii-detector", "good-chat"];
  const models = {};
  for (const id of ids) models[id] = { id, name: "Clean Name " + id };
  // names are clean-ish but contain the ids; use ids only by giving neutral names:
  for (const id of ids) models[id] = { id, name: "Neutral" };
  const out = providerModels({ models });
  assert.deepEqual(out.map((m) => m.id), ["good-chat"]);
});
