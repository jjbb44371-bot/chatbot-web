import { test } from "node:test";
import assert from "node:assert/strict";
import { parseTextToolCalls, extractToolCalls, stripToolMarkup, parseToolArgs } from "../../coding-agent/src/services/llm.js";
const argsOf = (content) => {
  const calls = parseTextToolCalls(content);
  assert.equal(calls.length, 1);
  return JSON.parse(calls[0].function.arguments);
};

test("parseTextToolCalls: args JSON parsed when valid, ignored when broken", () => {
  const a = argsOf('<invoke name="shell"><command>npm</command><args>["test", "--watch"]</args></invoke>');
  assert.deepEqual(a.args, ["test", "--watch"]);
  const b = argsOf('<invoke name="shell"><command>npm</command><args>{"flag":true}</args></invoke>');
  assert.deepEqual(b.args, { flag: true });
  const c = argsOf('<invoke name="shell"><command>npm</command><args>[oops</args></invoke>');
  assert.equal(c.args, undefined);
  assert.equal(c.command, "npm");
});
