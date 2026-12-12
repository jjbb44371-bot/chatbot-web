import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyProvider } from "../../coding-agent/src/services/providers.js";

test("classify hardcoded google: unknown npm / no api still resolves fixed openai endpoint", () => {
  assert.deepEqual(classifyProvider("google", { npm: "@ai-sdk/unknown-thing" }), { kind: "openai", baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai" });
  assert.deepEqual(classifyProvider("google", {}), { kind: "openai", baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai" });
});
