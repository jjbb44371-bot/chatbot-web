import { test } from "node:test";
import assert from "node:assert/strict";
import { encodeModelId, HARDCODED_COMPAT } from "../../coding-agent/src/services/providers.js";

test("encodeModelId joins provider/model verbatim (model id may contain slashes)", () => {
  assert.equal(encodeModelId("openai", "gpt-x"), "openai/gpt-x");
  assert.equal(encodeModelId("nvidia", "minimaxai/minimax-m3.1-flash"), "nvidia/minimaxai/minimax-m3.1-flash");
});
test("HARDCODED_COMPAT has all main keys with https base urls", () => {
  for (const k of ["openai", "groq", "google", "mistral", "xai", "togetherai", "deepinfra", "cerebras", "perplexity"])
    assert.match(HARDCODED_COMPAT[k] || "", new RegExp("^https://"), k);
  assert.equal(HARDCODED_COMPAT.perplexity, "https://api.perplexity.ai");
});
