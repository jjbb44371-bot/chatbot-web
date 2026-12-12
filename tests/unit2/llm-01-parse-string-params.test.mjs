import { test } from "node:test";
import assert from "node:assert/strict";
import { parseTextToolCalls, extractToolCalls, stripToolMarkup, parseToolArgs } from "../../coding-agent/src/services/llm.js";
const argsOf = (content) => {
  const calls = parseTextToolCalls(content);
  assert.equal(calls.length, 1);
  return JSON.parse(calls[0].function.arguments);
};

test("parseTextToolCalls: string params (query/path/command/jobId/input/...)", () => {
  const a = argsOf('<invoke name="shell"><command>npm</command><workdir>src</workdir><jobId>job-9</jobId><input>ls\n</input></invoke>');
  assert.deepEqual(a, { command: "npm", workdir: "src", jobId: "job-9", input: "ls" });
  const b = argsOf('<tool_call><invoke name="websearch"><query>node releases</query><url>https://x.test</url><path>a/b.js</path><pattern>hello</pattern><include>*.ts</include><format>markdown</format><question>Pick?</question></invoke></tool_call>');
  assert.equal(b.query, "node releases");
  assert.equal(b.url, "https://x.test");
  assert.equal(b.path, "a/b.js");
  assert.equal(b.pattern, "hello");
  assert.equal(b.include, "*.ts");
  assert.equal(b.format, "markdown");
  assert.equal(b.question, "Pick?");
  const c = argsOf('<invoke name="edit"><oldText>foo</oldText><newText>bar</newText><content>full text</content><code>return 1</code></invoke>');
  assert.deepEqual(c, { oldText: "foo", newText: "bar", content: "full text", code: "return 1" });
});
test("parseTextToolCalls: call shape has id/type/function.name", () => {
  const calls = parseTextToolCalls('<invoke name="read"><path>x.txt</path></invoke>');
  assert.equal(calls[0].type, "function");
  assert.equal(calls[0].function.name, "read");
  assert.match(calls[0].id, /^call_/);
});
