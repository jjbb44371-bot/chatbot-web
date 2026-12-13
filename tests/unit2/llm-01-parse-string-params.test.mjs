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
test("parseTextToolCalls: tham số team_* (title/detail/assignee/dependsOn/taskId)", () => {
  const a = argsOf('<invoke name="team_task_create"><title>Viết module</title><detail>chi tiết việc</detail><assignee>math-scout</assignee><dependsOn>[147, 148, 149]</dependsOn></invoke>');
  assert.equal(a.title, "Viết module");
  assert.equal(a.detail, "chi tiết việc");
  assert.equal(a.assignee, "math-scout");
  assert.equal(a.dependsOn, "[147, 148, 149]");
  const b = argsOf('<invoke name="team_task_claim"><taskId>147</taskId></invoke>');
  assert.equal(b.taskId, 147);
  const c = argsOf('<invoke name="subagent"><profile>explore</profile><task>làm việc con</task><name>researcher</name></invoke>');
  assert.equal(c.profile, "explore");
  assert.equal(c.task, "làm việc con");
  assert.equal(c.name, "researcher");
});
test("parseTextToolCalls: call shape has id/type/function.name", () => {
  const calls = parseTextToolCalls('<invoke name="read"><path>x.txt</path></invoke>');
  assert.equal(calls[0].type, "function");
  assert.equal(calls[0].function.name, "read");
  assert.match(calls[0].id, /^call_/);
});
