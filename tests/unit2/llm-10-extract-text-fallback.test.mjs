import { test } from "node:test";
import assert from "node:assert/strict";
import { parseTextToolCalls, extractToolCalls, stripToolMarkup, parseToolArgs } from "../../coding-agent/src/services/llm.js";
const argsOf = (content) => {
  const calls = parseTextToolCalls(content);
  assert.equal(calls.length, 1);
  return JSON.parse(calls[0].function.arguments);
};

test("extractToolCalls falls back to text invokes; empty inputs give []", () => {
  const out = extractToolCalls({ content: '<invoke name="read"><path>x.txt</path></invoke>' });
  assert.equal(out.length, 1);
  assert.equal(out[0].function.name, "read");
  const out2 = extractToolCalls({ tool_calls: [], content: '<invoke name="grep"><pattern>hi</pattern></invoke>' });
  assert.equal(out2.length, 1);
  assert.deepEqual(extractToolCalls({}), []);
  assert.deepEqual(extractToolCalls(null), []);
  assert.deepEqual(extractToolCalls({ content: "plain answer" }), []);
});
