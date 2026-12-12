import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyProvider } from "../../coding-agent/src/services/providers.js";

test("classify: openai-compatible/openrouter without api -> null (non-hardcoded)", () => {
  assert.equal(classifyProvider("custom1", { npm: "@ai-sdk/openai-compatible" }), null);
  assert.equal(classifyProvider("custom2", { npm: "@ai-sdk/openai-compatible", api: "" }), null);
  assert.equal(classifyProvider("custom3", { npm: "openrouter" }), null);
  assert.equal(classifyProvider("custom4", { npm: "openrouter", api: "" }), null);
});
