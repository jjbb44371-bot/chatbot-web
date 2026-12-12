import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyProvider } from "../../coding-agent/src/services/providers.js";

test("classify: @ai-sdk/anthropic -> native anthropic, fixed baseUrl, api ignored", () => {
  assert.deepEqual(classifyProvider("anthropic", { npm: "@ai-sdk/anthropic", api: "https://ignored.test" }),
    { kind: "anthropic", baseUrl: "https://api.anthropic.com" });
  assert.equal(classifyProvider("claude", { npm: "@ai-sdk/anthropic" }).kind, "anthropic");
});
