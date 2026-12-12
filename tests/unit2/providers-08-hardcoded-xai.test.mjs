import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyProvider } from "../../coding-agent/src/services/providers.js";

test("classify hardcoded xai: unknown npm / no api still resolves fixed openai endpoint", () => {
  assert.deepEqual(classifyProvider("xai", { npm: "@ai-sdk/unknown-thing" }), { kind: "openai", baseUrl: "https://api.x.ai/v1" });
  assert.deepEqual(classifyProvider("xai", {}), { kind: "openai", baseUrl: "https://api.x.ai/v1" });
});
