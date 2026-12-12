import { test } from "node:test";
import assert from "node:assert/strict";
import { parseTextToolCalls, extractToolCalls, stripToolMarkup, parseToolArgs } from "../../coding-agent/src/services/llm.js";
const argsOf = (content) => {
  const calls = parseTextToolCalls(content);
  assert.equal(calls.length, 1);
  return JSON.parse(calls[0].function.arguments);
};

test("parseTextToolCalls: options JSON array is stringified and capped at 8; bad/non-array JSON ignored", () => {
  const a = argsOf('<invoke name="question"><options>["a", 1, true, "b", "c", "d", "e", "f", "g", "h"]</options></invoke>');
  assert.deepEqual(a.options, ["a", "1", "true", "b", "c", "d", "e", "f"]);
  const b = argsOf('<invoke name="question"><question>q</question><options>[broken</options></invoke>');
  assert.equal(b.options, undefined);
  const c = argsOf('<invoke name="question"><question>q</question><options>{"x":1}</options></invoke>');
  assert.equal(c.options, undefined);
});
