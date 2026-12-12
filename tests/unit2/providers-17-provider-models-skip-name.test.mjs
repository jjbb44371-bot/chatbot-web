import { test } from "node:test";
import assert from "node:assert/strict";
import { providerModels } from "../../coding-agent/src/services/providers.js";

test("providerModels: CHAT_SKIP_RE on name drops model even with clean id (case-insensitive)", () => {
  const out = providerModels({ models: {
    a: { id: "model-a", name: "Embedding Deluxe" },
    b: { id: "model-b", name: "GUARD rail" },
    c: { id: "model-c", name: "CLIP vision encoder" },
    d: { id: "model-d", name: "Plain Chat Model" },
  }});
  assert.deepEqual(out.map((m) => m.id), ["model-d"]);
});
