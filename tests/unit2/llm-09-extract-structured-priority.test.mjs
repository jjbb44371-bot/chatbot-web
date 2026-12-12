import { test } from "node:test";
import assert from "node:assert/strict";
import { parseTextToolCalls, extractToolCalls, stripToolMarkup, parseToolArgs } from "../../coding-agent/src/services/llm.js";
const argsOf = (content) => {
  const calls = parseTextToolCalls(content);
  assert.equal(calls.length, 1);
  return JSON.parse(calls[0].function.arguments);
};

test("extractToolCalls prefers structured tool_calls over text invokes", () => {
  const structured = [{ id: "s1", type: "function", function: { name: "read", arguments: "{}" } }];
  const msg = { tool_calls: structured, content: '<invoke name="shell"><command>ls</command></invoke>' };
  const out = extractToolCalls(msg);
  assert.equal(out, structured);
  assert.equal(out[0].id, "s1");
});
