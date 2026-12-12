import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyProvider } from "../../coding-agent/src/services/providers.js";

test("classify hardcoded togetherai: unknown npm / no api still resolves fixed openai endpoint", () => {
  assert.deepEqual(classifyProvider("togetherai", { npm: "@ai-sdk/unknown-thing" }), { kind: "openai", baseUrl: "https://api.together.xyz/v1" });
  assert.deepEqual(classifyProvider("togetherai", {}), { kind: "openai", baseUrl: "https://api.together.xyz/v1" });
});
