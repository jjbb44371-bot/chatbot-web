import { test } from "node:test";
import assert from "node:assert/strict";
import { parseTextToolCalls, extractToolCalls, stripToolMarkup, parseToolArgs } from "../../coding-agent/src/services/llm.js";
const argsOf = (content) => {
  const calls = parseTextToolCalls(content);
  assert.equal(calls.length, 1);
  return JSON.parse(calls[0].function.arguments);
};

test("stripToolMarkup removes blocks containing jobId/input/pty and strips orphan new tags", () => {
  const inside = "keep1 <tool_call><invoke name=\"shell_status\"><jobId>j1</jobId><input>secret-input</input><pty>true</pty></invoke></tool_call> keep2";
  const a = stripToolMarkup(inside);
  assert.ok(a.includes("keep1") && a.includes("keep2"), a);
  assert.ok(!a.includes("j1") && !a.includes("secret-input") && !a.includes("<jobId>"), a);
  const orphan = "x <tool_call><invoke name=\"read\"><path>p</path></invoke></tool_call> mid <jobId>jj</jobId><input>ii</input><pty>false</pty> end";
  const b = stripToolMarkup(orphan);
  assert.ok(!b.includes("<jobId>") && !b.includes("</jobId>") && !b.includes("<input>") && !b.includes("<pty>"), b);
  assert.ok(b.includes("x") && b.includes("end"), b);
});
