import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyProvider } from "../../coding-agent/src/services/providers.js";

test("classify hardcoded perplexity: unknown npm / no api still resolves fixed openai endpoint", () => {
  assert.deepEqual(classifyProvider("perplexity", { npm: "@ai-sdk/unknown-thing" }), { kind: "openai", baseUrl: "https://api.perplexity.ai" });
  assert.deepEqual(classifyProvider("perplexity", {}), { kind: "openai", baseUrl: "https://api.perplexity.ai" });
});
