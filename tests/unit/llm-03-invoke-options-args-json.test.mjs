import { test } from "node:test";
import assert from "node:assert/strict";
import { parseTextToolCalls } from "../../coding-agent/src/services/llm.js";

const argsOf = (xml) => JSON.parse(parseTextToolCalls(xml)[0].function.arguments);

test("options tag: JSON array is stringified element-wise", () => {
  const args = argsOf('<invoke name="question"><question>pick?</question><options>["a", 1, true, null]</options></invoke>');
  assert.deepEqual(args.options, ["a", "1", "true", "null"]);
});

test("options tag: capped at 8 entries", () => {
  const many = JSON.stringify(Array.from({ length: 12 }, (_, i) => `opt${i}`));
  const args = argsOf(`<invoke name="question"><options>${many}</options></invoke>`);
  assert.equal(args.options.length, 8);
  assert.equal(args.options[7], "opt7");
});

test("options tag: invalid JSON or non-array JSON is ignored", () => {
  assert.ok(!("options" in argsOf('<invoke name="question"><options>not json</options></invoke>')));
  assert.ok(!("options" in argsOf('<invoke name="question"><options>{"a":1}</options></invoke>')));
});

test("args tag: JSON array/object is parsed through as-is", () => {
  assert.deepEqual(argsOf('<invoke name="shell"><command>node</command><args>["-e","console.log(1)"]</args></invoke>').args, ["-e", "console.log(1)"]);
  assert.deepEqual(argsOf('<invoke name="x"><args>{"k":2}</args></invoke>').args, { k: 2 });
  assert.ok(!("args" in argsOf('<invoke name="x"><args>broken[</args></invoke>')));
});
