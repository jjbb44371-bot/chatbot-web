import { test } from "node:test";
import assert from "node:assert/strict";
import { parseTextToolCalls, extractToolCalls, stripToolMarkup, parseToolArgs } from "../../coding-agent/src/services/llm.js";
const argsOf = (content) => {
  const calls = parseTextToolCalls(content);
  assert.equal(calls.length, 1);
  return JSON.parse(calls[0].function.arguments);
};

test("stripToolMarkup removes invoke/tool_call blocks; plain text without markers returned unchanged", () => {
  const a = stripToolMarkup('a <invoke name="read"><path>p</path></invoke> b');
  assert.equal(a.replace(/\s+/g, " "), "a b");
  const plain = "plain <pty>not-markup</pty> text";
  assert.equal(stripToolMarkup(plain), plain);
  assert.equal(stripToolMarkup(""), "");
  const mm = stripToolMarkup("before ]minimax[> after");
  assert.ok(mm.includes("before") && mm.includes("after") && !mm.includes("minimax"), mm);
});
