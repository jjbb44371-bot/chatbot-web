import { test } from "node:test";
import assert from "node:assert/strict";
import { parseTextToolCalls, extractToolCalls, stripToolMarkup, parseToolArgs } from "../../coding-agent/src/services/llm.js";
const argsOf = (content) => {
  const calls = parseTextToolCalls(content);
  assert.equal(calls.length, 1);
  return JSON.parse(calls[0].function.arguments);
};

test("parseToolArgs passes objects through, parses JSON strings, tolerates junk", () => {
  const obj = { path: "a.js", limit: 3 };
  assert.equal(parseToolArgs({ function: { arguments: obj } }), obj);
  assert.deepEqual(parseToolArgs({ function: { arguments: '{"a":1}' } }), { a: 1 });
  assert.deepEqual(parseToolArgs({ function: { arguments: "{broken" } }), {});
  assert.deepEqual(parseToolArgs({ function: {} }), {});
  assert.deepEqual(parseToolArgs({}), {});
  assert.deepEqual(parseToolArgs(null), {});
});
