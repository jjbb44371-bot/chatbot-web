import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyProvider } from "../../coding-agent/src/services/providers.js";

test("classifyProvider: npm @ai-sdk/anthropic -> anthropic native", () => {
  assert.deepEqual(classifyProvider("anthropic", { npm: "@ai-sdk/anthropic", api: "https://ignored.test" }), {
    kind: "anthropic",
    baseUrl: "https://api.anthropic.com",
  });
});

test("classifyProvider: anthropic wins even without api field", () => {
  const r = classifyProvider("claude", { npm: "@ai-sdk/anthropic" });
  assert.equal(r.kind, "anthropic");
  assert.match(r.baseUrl, /^https:\/\/api\.anthropic\.com$/);
});
