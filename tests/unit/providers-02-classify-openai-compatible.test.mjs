import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyProvider } from "../../coding-agent/src/services/providers.js";

test("openai-compatible npm + api -> openai kind, trailing slashes trimmed", () => {
  assert.deepEqual(
    classifyProvider("someprovider", { npm: "@ai-sdk/openai-compatible", api: "https://api.example.test/v1///" }),
    { kind: "openai", baseUrl: "https://api.example.test/v1" },
  );
});

test("npm containing openrouter + api -> openai kind", () => {
  const r = classifyProvider("openrouter", { npm: "@openrouter/ai-sdk-provider", api: "https://openrouter.ai/api/v1/" });
  assert.deepEqual(r, { kind: "openai", baseUrl: "https://openrouter.ai/api/v1" });
});

test("openai-compatible npm without api (non-hardcoded id) -> null", () => {
  assert.equal(classifyProvider("someprovider", { npm: "@ai-sdk/openai-compatible" }), null);
});
