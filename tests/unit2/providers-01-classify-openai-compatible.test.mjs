import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyProvider } from "../../coding-agent/src/services/providers.js";

test("classify: npm @ai-sdk/openai-compatible + api -> openai kind", () => {
  assert.deepEqual(
    classifyProvider("some-provider", { npm: "@ai-sdk/openai-compatible", api: "https://api.example.test/v1" }),
    { kind: "openai", baseUrl: "https://api.example.test/v1" },
  );
});
test("classify: openai-compatible needs api field (checked separately)", () => {
  assert.equal(classifyProvider("some-provider", { npm: "@ai-sdk/openai-compatible", api: "https://x.test" }).kind, "openai");
});
