import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyProvider } from "../../coding-agent/src/services/providers.js";

test("classify hardcoded deepinfra: unknown npm / no api still resolves fixed openai endpoint", () => {
  assert.deepEqual(classifyProvider("deepinfra", { npm: "@ai-sdk/unknown-thing" }), { kind: "openai", baseUrl: "https://api.deepinfra.com/v1/openai" });
  assert.deepEqual(classifyProvider("deepinfra", {}), { kind: "openai", baseUrl: "https://api.deepinfra.com/v1/openai" });
});
