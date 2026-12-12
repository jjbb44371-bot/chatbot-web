import { test } from "node:test";
import assert from "node:assert/strict";
import { parseTextToolCalls } from "../../coding-agent/src/services/llm.js";

const argsOf = (xml) => JSON.parse(parseTextToolCalls(xml)[0].function.arguments);

test("numeric tags become real numbers", () => {
  const args = argsOf('<invoke name="read"><path>a.txt</path><offset>5</offset><limit>10</limit><timeout>30000</timeout><startLine>2</startLine><endLine>9</endLine></invoke>');
  assert.deepEqual(args, { path: "a.txt", offset: 5, limit: 10, timeout: 30000, startLine: 2, endLine: 9 });
  assert.equal(typeof args.offset, "number");
});

test("non-digit numeric values are dropped, not coerced", () => {
  const args = argsOf('<invoke name="read"><path>a.txt</path><offset>-3</offset><limit>1.5</limit><timeout>abc</timeout></invoke>');
  assert.deepEqual(args, { path: "a.txt" });
});

test("boolean tags: exactly 'true' -> true, anything else truthy -> false", () => {
  const args = argsOf('<invoke name="edit"><path>a.txt</path><replaceAll>true</replaceAll><literal>false</literal><caseSensitive>yes</caseSensitive><hidden>true</hidden><force>TRUE</force><pty>false</pty></invoke>');
  assert.equal(args.replaceAll, true);
  assert.equal(args.hidden, true);
  assert.equal(args.literal, false);
  assert.equal(args.pty, false);
  assert.equal(args.caseSensitive, false);
  assert.equal(args.force, false);
});
