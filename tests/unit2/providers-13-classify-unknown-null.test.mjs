import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyProvider } from "../../coding-agent/src/services/providers.js";

test("classify: unknown provider with unrelated npm -> null even when api present", () => {
  assert.equal(classifyProvider("totally-unknown", { npm: "@ai-sdk/some-other-sdk", api: "https://x.test/v1" }), null);
  assert.equal(classifyProvider("totally-unknown", {}), null);
  assert.equal(classifyProvider("totally-unknown", null), null);
  assert.equal(classifyProvider("totally-unknown", undefined), null);
  assert.equal(classifyProvider("totally-unknown", "not-an-object"), null);
});
