import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyProvider } from "../../coding-agent/src/services/providers.js";

test("hardcoded provider ids fall back to HARDCODED_COMPAT even without api", () => {
  assert.deepEqual(classifyProvider("openai", {}), { kind: "openai", baseUrl: "https://api.openai.com/v1" });
  assert.deepEqual(classifyProvider("groq", { npm: "@ai-sdk/openai-compatible" }), {
    kind: "openai",
    baseUrl: "https://api.groq.com/openai/v1",
  });
  assert.equal(classifyProvider("xai", { npm: "something-else" }).kind, "openai");
});

test("unknown provider / invalid payload -> null", () => {
  assert.equal(classifyProvider("totally-unknown", { npm: "@ai-sdk/google-generative-ai", api: "https://x.test" }), null);
  assert.equal(classifyProvider("openai", null), null);
  assert.equal(classifyProvider("openai", undefined), null);
  assert.equal(classifyProvider("openai", "not-an-object"), null);
});
