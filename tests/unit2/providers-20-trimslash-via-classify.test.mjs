import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyProvider } from "../../coding-agent/src/services/providers.js";

test("trimSlash via classify: trailing slashes stripped, no trailing slash untouched", () => {
  const mk = (api) => classifyProvider("custom", { npm: "@ai-sdk/openai-compatible", api }).baseUrl;
  assert.equal(mk("https://api.example.test/v1///"), "https://api.example.test/v1");
  assert.equal(mk("https://api.example.test/v1/"), "https://api.example.test/v1");
  assert.equal(mk("https://api.example.test/v1"), "https://api.example.test/v1");
  assert.equal(mk("https://api.example.test"), "https://api.example.test");
});
