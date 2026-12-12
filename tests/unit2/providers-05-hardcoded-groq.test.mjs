import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyProvider } from "../../coding-agent/src/services/providers.js";

test("classify hardcoded groq: unknown npm / no api still resolves fixed openai endpoint", () => {
  assert.deepEqual(classifyProvider("groq", { npm: "@ai-sdk/unknown-thing" }), { kind: "openai", baseUrl: "https://api.groq.com/openai/v1" });
  assert.deepEqual(classifyProvider("groq", {}), { kind: "openai", baseUrl: "https://api.groq.com/openai/v1" });
});
