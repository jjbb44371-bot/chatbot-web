import { test } from "node:test";
import assert from "node:assert/strict";
import { buildAnthropicBody } from "../../coding-agent/src/services/providers.js";

test("system messages are collected and joined, not sent as messages", () => {
  const body = buildAnthropicBody({ model: "claude-x", messages: [
    { role: "system", content: "SYS1" },
    { role: "system", content: "  " },
    { role: "user", content: "hello" },
    { role: "system", content: "SYS2" },
  ]});
  assert.equal(body.system, "SYS1\n\nSYS2");
  assert.deepEqual(body.messages, [{ role: "user", content: [{ type: "text", text: "hello" }] }]);
  assert.equal(body.model, "claude-x");
  assert.equal(body.max_tokens, 4096);
  assert.equal(body.temperature, 0.3);
  assert.equal(body.stream, false);
});

test("tool role becomes a user tool_result block; consecutive user tool_results merge", () => {
  const body = buildAnthropicBody({ model: "m", messages: [
    { role: "user", content: "go" },
    { role: "tool", tool_call_id: "t1", content: "result-1" },
    { role: "tool", tool_call_id: "t2", content: { any: "json" } },
  ]});
  assert.equal(body.messages.length, 1);
  const blocks = body.messages[0].content;
  assert.deepEqual(blocks[1], { type: "tool_result", tool_use_id: "t1", content: "result-1" });
  assert.deepEqual(blocks[2], { type: "tool_result", tool_use_id: "t2", content: '{"any":"json"}' });
});

test("assistant tool_calls become tool_use blocks with parsed JSON input", () => {
  const body = buildAnthropicBody({ model: "m", messages: [
    { role: "assistant", content: "reading now", tool_calls: [
      { id: "call1", function: { name: "read", arguments: '{"path":"a.txt"}' } },
      { id: "call2", function: { name: "glob", arguments: "not-json" } },
    ]},
  ]});
  assert.deepEqual(body.messages[0], { role: "assistant", content: [
    { type: "text", text: "reading now" },
    { type: "tool_use", id: "call1", name: "read", input: { path: "a.txt" } },
    { type: "tool_use", id: "call2", name: "glob", input: {} },
  ]});
});

test("tools are mapped to Anthropic schema and tool_choice defaults to auto", () => {
  const body = buildAnthropicBody({ model: "m", messages: [{ role: "user", content: "x" }], tools: [
    { type: "function", function: { name: "read", description: "read a file", parameters: { type: "object", properties: { path: { type: "string" } } } } },
  ]});
  assert.deepEqual(body.tools, [{ name: "read", description: "read a file", input_schema: { type: "object", properties: { path: { type: "string" } } } }]);
  assert.deepEqual(body.tool_choice, { type: "auto" });
  const none = buildAnthropicBody({ model: "m", messages: [], tools: body.tools.map((t) => ({ function: { name: t.name } })), toolChoice: "none" });
  assert.deepEqual(none.tool_choice, { type: "none" });
  assert.deepEqual(none.tools[0].input_schema, { type: "object", properties: {} });
});

test("no system/tools keys when absent; max_tokens floors at 1 and defaults on 0", () => {
  const body = buildAnthropicBody({ model: "m", maxTokens: -5, messages: [{ role: "user", content: "x" }] });
  assert.ok(!("system" in body));
  assert.ok(!("tools" in body));
  assert.equal(body.max_tokens, 1);
  // 0 is falsy -> falls back to the 4096 default (Number(maxTokens) || 4096)
  assert.equal(buildAnthropicBody({ model: "m", maxTokens: 0, messages: [] }).max_tokens, 4096);
});
