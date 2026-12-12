import { test } from "node:test";
import assert from "node:assert/strict";
import { providerModels } from "../../coding-agent/src/services/providers.js";

test("providerModels: drops models whose output modalities are non-empty and lack text", () => {
  const out = providerModels({ models: {
    img: { id: "img-only", modalities: { input: ["text"], output: ["image"] } },
    aud: { id: "aud-only", modalities: { input: ["text"], output: ["audio"] } },
    both: { id: "text-image", modalities: { input: ["text"], output: ["text", "image"] } },
    empty: { id: "empty-out", modalities: { input: ["text"], output: [] } },
    none: { id: "no-modalities" },
  }});
  assert.deepEqual(out.map((m) => m.id).sort(), ["empty-out", "no-modalities", "text-image"]);
});
