import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyProvider } from "../../coding-agent/src/services/providers.js";

test("classify hardcoded mistral: unknown npm / no api still resolves fixed openai endpoint", () => {
  assert.deepEqual(classifyProvider("mistral", { npm: "@ai-sdk/unknown-thing" }), { kind: "openai", baseUrl: "https://api.mistral.ai/v1" });
  assert.deepEqual(classifyProvider("mistral", {}), { kind: "openai", baseUrl: "https://api.mistral.ai/v1" });
});
