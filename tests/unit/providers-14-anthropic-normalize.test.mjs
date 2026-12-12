import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeAnthropicResponse } from "../../coding-agent/src/services/providers.js";

test("text blocks concatenate; thinking blocks become reasoning_content", () => {
  const r = normalizeAnthropicResponse({ content: [
    { type: "thinking", thinking: "hmm " },
    { type: "text", text: "hel" },
    { type: "thinking", thinking: "more" },
    { type: "text", text: "lo" },
  ]});
  assert.equal(r.content, "hello");
  assert.equal(r.reasoning_content, "hmm more");
  assert.ok(!("tool_calls" in r));
});

test("tool_use blocks become OpenAI-shaped tool_calls with stringified arguments", () => {
  const r = normalizeAnthropicResponse({ content: [
    { type: "text", text: "calling" },
    { type: "tool_use", id: "tu1", name: "read", input: { path: "a.txt", offset: 3 } },
    { type: "tool_use", id: "tu2", name: "glob" },
  ]});
  assert.equal(r.content, "calling");
  assert.deepEqual(r.tool_calls, [
    { id: "tu1", type: "function", function: { name: "read", arguments: '{"path":"a.txt","offset":3}' } },
    { id: "tu2", type: "function", function: { name: "glob", arguments: "{}" } },
  ]);
});

test("empty / malformed payloads normalize to empty strings", () => {
  assert.deepEqual(normalizeAnthropicResponse(null), { content: "", reasoning_content: "" });
  assert.deepEqual(normalizeAnthropicResponse({}), { content: "", reasoning_content: "" });
  assert.deepEqual(normalizeAnthropicResponse({ content: "nope" }), { content: "", reasoning_content: "" });
});
