import { test } from "node:test";
import assert from "node:assert/strict";
import { parseTextToolCalls } from "../../coding-agent/src/services/llm.js";

const argsOf = (calls) => JSON.parse(calls[0].function.arguments);

test("invoke with string params yields a function call with JSON arguments", () => {
  const content = '<invoke name="websearch"><query>node 24 release</query></invoke>';
  const calls = parseTextToolCalls(content);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].type, "function");
  assert.equal(calls[0].function.name, "websearch");
  assert.ok(calls[0].id.startsWith("call_"));
  assert.deepEqual(argsOf(calls), { query: "node 24 release" });
});

test("multiple string tags on one invoke + whitespace is trimmed", () => {
  const content = '<invoke name="read"><path>  src/server.js  </path><include>*.js</include></invoke>';
  assert.deepEqual(argsOf(parseTextToolCalls(content)), { path: "src/server.js", include: "*.js" });
});

test("several invokes in one content produce several calls in order", () => {
  const content = 'text <invoke name="read"><path>a.txt</path></invoke> mid <invoke name="glob"><pattern>**/*.js</pattern></invoke>';
  const calls = parseTextToolCalls(content);
  assert.deepEqual(calls.map((c) => c.function.name), ["read", "glob"]);
});

test("unknown inner tags are ignored; empty invoke yields empty args object", () => {
  const calls = parseTextToolCalls('<invoke name="read"><path>a.txt</path><bogusTag>zzz</bogusTag></invoke><invoke name="ping"></invoke>');
  assert.deepEqual(argsOf([calls[0]]), { path: "a.txt" });
  assert.deepEqual(JSON.parse(calls[1].function.arguments), {});
});
