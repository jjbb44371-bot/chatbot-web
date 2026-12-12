import { test } from "node:test";
import assert from "node:assert/strict";
import { extractToolCalls, parseToolArgs } from "../../coding-agent/src/services/llm.js";

test("structured tool_calls take priority over text invokes in content", () => {
  const structured = [{ id: "s1", type: "function", function: { name: "read", arguments: '{"path":"a.txt"}' } }];
  const msg = { tool_calls: structured, content: '<invoke name="glob"><pattern>*</pattern></invoke>' };
  assert.equal(extractToolCalls(msg), structured);
});

test("falls back to text invokes when there are no structured tool_calls", () => {
  const fromEmpty = extractToolCalls({ tool_calls: [], content: '<invoke name="read"><path>a.txt</path></invoke>' });
  assert.equal(fromEmpty.length, 1);
  assert.equal(fromEmpty[0].function.name, "read");
  const fromMissing = extractToolCalls({ content: '<invoke name="glob"><pattern>*</pattern></invoke>' });
  assert.equal(fromMissing[0].function.name, "glob");
});

test("no tool calls anywhere -> [], and nullish messages tolerated", () => {
  assert.deepEqual(extractToolCalls({ content: "plain answer" }), []);
  assert.deepEqual(extractToolCalls({}), []);
  assert.deepEqual(extractToolCalls(null), []);
  assert.deepEqual(extractToolCalls(undefined), []);
});

test("parseToolArgs parses JSON strings, passes objects through, {} on garbage", () => {
  assert.deepEqual(parseToolArgs({ function: { arguments: '{"a":1}' } }), { a: 1 });
  const obj = { b: 2 };
  assert.equal(parseToolArgs({ function: { arguments: obj } }), obj);
  assert.deepEqual(parseToolArgs({ function: { arguments: "not json" } }), {});
  assert.deepEqual(parseToolArgs({}), {});
  assert.deepEqual(parseToolArgs(null), {});
});
