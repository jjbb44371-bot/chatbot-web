import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyProvider } from "../../coding-agent/src/services/providers.js";

test("classify hardcoded openai: unknown npm / no api still resolves fixed openai endpoint", () => {
  assert.deepEqual(classifyProvider("openai", { npm: "@ai-sdk/unknown-thing" }), { kind: "openai", baseUrl: "https://api.openai.com/v1" });
  assert.deepEqual(classifyProvider("openai", {}), { kind: "openai", baseUrl: "https://api.openai.com/v1" });
});
