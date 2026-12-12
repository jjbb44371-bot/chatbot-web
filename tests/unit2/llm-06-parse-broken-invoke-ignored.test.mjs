import { test } from "node:test";
import assert from "node:assert/strict";
import { parseTextToolCalls, extractToolCalls, stripToolMarkup, parseToolArgs } from "../../coding-agent/src/services/llm.js";
const argsOf = (content) => {
  const calls = parseTextToolCalls(content);
  assert.equal(calls.length, 1);
  return JSON.parse(calls[0].function.arguments);
};

test("parseTextToolCalls: broken/unclosed invokes are ignored", () => {
  assert.deepEqual(parseTextToolCalls('<invoke name="read"><path>x</path>'), []);
  assert.deepEqual(parseTextToolCalls("<invoke name=read><path>x</path></invoke>"), []);
  assert.deepEqual(parseTextToolCalls("no invokes here at all"), []);
  assert.deepEqual(parseTextToolCalls(""), []);
  assert.deepEqual(parseTextToolCalls(null), []);
  const mixed = parseTextToolCalls('<invoke name="a"><path>x</path></invoke> junk <invoke name="b"><path>y</path>');
  assert.equal(mixed.length, 1);
  assert.equal(mixed[0].function.name, "a");
});
