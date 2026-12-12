import { test } from "node:test";
import assert from "node:assert/strict";
import { encodeModelId, resolveProvider } from "../../coding-agent/src/services/providers.js";

const providers = [
  { providerId: "openai", models: [] },
  { providerId: "nvidia", models: [] },
];

test("encodeModelId joins provider/model with a single slash", () => {
  assert.equal(encodeModelId("openai", "gpt-x"), "openai/gpt-x");
  assert.equal(encodeModelId("nvidia", "minimaxai/minimax-m3.1-flash"), "nvidia/minimaxai/minimax-m3.1-flash");
});

test("resolveProvider: provider-prefixed id resolves on first slash", async () => {
  const r = await resolveProvider("openai/gpt-x/small", providers);
  assert.equal(r.provider.providerId, "openai");
  assert.equal(r.modelId, "gpt-x/small");
  assert.equal(r.encodedId, "openai/gpt-x/small");
});

test("resolveProvider: bare legacy NVIDIA id falls back to nvidia provider", async () => {
  const r = await resolveProvider("minimaxai/minimax-m3.1-flash", providers);
  assert.equal(r.provider.providerId, "nvidia");
  assert.equal(r.modelId, "minimaxai/minimax-m3.1-flash");
  assert.equal(r.encodedId, "nvidia/minimaxai/minimax-m3.1-flash");
});

test("resolveProvider: unresolvable / empty -> null", async () => {
  assert.equal(await resolveProvider("unknown/model", [{ providerId: "openai", models: [] }]), null);
  assert.equal(await resolveProvider("", providers), null);
  assert.equal(await resolveProvider("openai/gpt-x", []), null);
});
