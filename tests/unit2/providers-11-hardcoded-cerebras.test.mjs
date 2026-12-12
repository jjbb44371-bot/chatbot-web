import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyProvider } from "../../coding-agent/src/services/providers.js";

test("classify hardcoded cerebras: unknown npm / no api still resolves fixed openai endpoint", () => {
  assert.deepEqual(classifyProvider("cerebras", { npm: "@ai-sdk/unknown-thing" }), { kind: "openai", baseUrl: "https://api.cerebras.ai/v1" });
  assert.deepEqual(classifyProvider("cerebras", {}), { kind: "openai", baseUrl: "https://api.cerebras.ai/v1" });
});
