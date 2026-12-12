import { test } from "node:test";
import assert from "node:assert/strict";
import { parseTextToolCalls, extractToolCalls, stripToolMarkup, parseToolArgs } from "../../coding-agent/src/services/llm.js";
const argsOf = (content) => {
  const calls = parseTextToolCalls(content);
  assert.equal(calls.length, 1);
  return JSON.parse(calls[0].function.arguments);
};

test("parseTextToolCalls: numeric params become Numbers; non pure-digit values ignored", () => {
  const a = argsOf('<invoke name="read"><path>x</path><offset>3</offset><limit>10</limit><timeout>5000</timeout><startLine>1</startLine><endLine>99</endLine></invoke>');
  assert.deepEqual(a, { path: "x", offset: 3, limit: 10, timeout: 5000, startLine: 1, endLine: 99 });
  const b = argsOf('<invoke name="read"><offset>3x</offset><limit>-1</limit><timeout>1.5</timeout></invoke>');
  assert.deepEqual(b, {});
});
