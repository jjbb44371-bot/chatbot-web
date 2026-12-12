import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyProvider } from "../../coding-agent/src/services/providers.js";

test("classify: npm containing 'openrouter' + api -> openai kind", () => {
  assert.equal(
    classifyProvider("openrouter", { npm: "@openrouter/ai-sdk-provider", api: "https://openrouter.ai/api/v1" }).baseUrl,
    "https://openrouter.ai/api/v1",
  );
  assert.equal(classifyProvider("or", { npm: "openrouter", api: "https://or.test/v1" }).kind, "openai");
  assert.equal(classifyProvider("or2", { npm: "some-openrouter-fork", api: "https://or2.test" }).kind, "openai");
});
