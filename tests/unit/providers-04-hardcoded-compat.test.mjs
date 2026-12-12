import { test } from "node:test";
import assert from "node:assert/strict";
import { HARDCODED_COMPAT } from "../../coding-agent/src/services/providers.js";

test("HARDCODED_COMPAT contains the major OpenAI-compatible providers", () => {
  for (const id of ["openai", "groq", "google", "mistral", "xai", "togetherai", "deepinfra", "cerebras", "perplexity"]) {
    assert.ok(id in HARDCODED_COMPAT, `missing ${id}`);
    assert.match(HARDCODED_COMPAT[id], /^https:\/\//, `${id} url must be https`);
  }
});

test("HARDCODED_COMPAT exact well-known endpoints", () => {
  assert.equal(HARDCODED_COMPAT.openai, "https://api.openai.com/v1");
  assert.equal(HARDCODED_COMPAT.groq, "https://api.groq.com/openai/v1");
  assert.equal(HARDCODED_COMPAT.google, "https://generativelanguage.googleapis.com/v1beta/openai");
  assert.equal(HARDCODED_COMPAT.mistral, "https://api.mistral.ai/v1");
  assert.equal(HARDCODED_COMPAT.xai, "https://api.x.ai/v1");
});
