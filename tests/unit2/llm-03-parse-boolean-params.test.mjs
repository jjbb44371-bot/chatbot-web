import { test } from "node:test";
import assert from "node:assert/strict";
import { parseTextToolCalls, extractToolCalls, stripToolMarkup, parseToolArgs } from "../../coding-agent/src/services/llm.js";
const argsOf = (content) => {
  const calls = parseTextToolCalls(content);
  assert.equal(calls.length, 1);
  return JSON.parse(calls[0].function.arguments);
};

test("parseTextToolCalls: boolean params are true only for the exact string 'true'", () => {
  const a = argsOf('<invoke name="edit"><replaceAll>true</replaceAll><literal>false</literal><caseSensitive>true</caseSensitive><hidden>yes</hidden><background>true</background><force>false</force><pty>true</pty></invoke>');
  assert.deepEqual(a, { replaceAll: true, literal: false, caseSensitive: true, hidden: false, background: true, force: false, pty: true });
});
