import { test } from "node:test";
import assert from "node:assert/strict";
import { parseTextToolCalls, stripToolMarkup } from "../../coding-agent/src/services/llm.js";

test("unclosed invoke is skipped; one good invoke still parses", () => {
  const content = '<invoke name="read"><path>a.txt</path></invoke> then <invoke name="glob"><pattern>**/*.js</pattern>';
  const calls = parseTextToolCalls(content);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].function.name, "read");
});

test("content without invokes yields [] (and null/undefined are tolerated)", () => {
  assert.deepEqual(parseTextToolCalls("just prose"), []);
  assert.deepEqual(parseTextToolCalls(""), []);
  assert.deepEqual(parseTextToolCalls(null), []);
  assert.deepEqual(parseTextToolCalls(undefined), []);
});

test("stripToolMarkup removes whole tool_call/invoke blocks but keeps surrounding prose", () => {
  const dirty = 'before <tool_call><invoke name="read"><path>x.txt</path></invoke></tool_call> after';
  assert.equal(stripToolMarkup(dirty), "before  after");
  const bare = 'a <invoke name="glob"><pattern>*</pattern></invoke> b';
  assert.equal(stripToolMarkup(bare), "a  b");
});

test("stripToolMarkup leaves markup-free text untouched (no trim side effect)", () => {
  assert.equal(stripToolMarkup("  plain text  "), "  plain text  ");
  assert.equal(stripToolMarkup(""), "");
});

test("stripToolMarkup drops stray leftover tags from a broken block", () => {
  const out = stripToolMarkup('keep <invoke name="read"><path>x</path> dropped?');
  assert.ok(!out.includes("<path>"), out);
  assert.ok(!out.includes("<invoke"), out);
  assert.ok(out.startsWith("keep"), out);
});
