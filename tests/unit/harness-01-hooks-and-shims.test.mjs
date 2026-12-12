import { test } from "node:test";
import assert from "node:assert/strict";
import * as harness from "../../coding-agent/src/agent/harness/index.js";
import * as shimNarration from "../../coding-agent/src/agent/narration.js";
import * as shimPending from "../../coding-agent/src/agent/pending.js";
import * as shimContext from "../../coding-agent/src/agent/context-meter.js";

test("legacy shims re-export the real harness modules", () => {
  assert.equal(shimNarration.summarizeArgs, harness.summarizeArgs);
  assert.equal(shimPending.waitApproval, harness.waitApproval);
  assert.equal(shimContext.estimateContextTokens, harness.estimateContextTokens);
});

test("preTool hook returning a string blocks the call", async () => {
  harness.clearRegisteredHooks();
  const off = harness.registerHook({
    preTool: (c) => (c.toolName === "shell" ? "chặn shell trong kiểm thử" : null),
  });
  try {
    assert.equal((await harness.runPreToolHooks({ toolName: "shell" })).block, "chặn shell trong kiểm thử");
    assert.equal((await harness.runPreToolHooks({ toolName: "read" })).block, null);
  } finally { off(); }
});

test("preTool hook returning false blocks with the default message", async () => {
  harness.clearRegisteredHooks();
  const off = harness.registerHook({ preTool: () => false });
  try {
    assert.match((await harness.runPreToolHooks({ toolName: "read" })).block, /harness hook/);
  } finally { off(); }
});

test("postTool hooks can replace the result; a throwing hook is skipped (fail-open)", async () => {
  harness.clearRegisteredHooks();
  harness.registerHook({ postTool: () => { throw new Error("hook hỏng"); } });
  const off = harness.registerHook({
    postTool: (c) => ({ resultText: c.resultText + " [đã qua hook]", status: "completed" }),
  });
  try {
    const post = await harness.runPostToolHooks({ toolName: "read", resultText: "nội dung", status: "error" });
    assert.equal(post.resultText, "nội dung [đã qua hook]");
    assert.equal(post.status, "completed");
  } finally {
    off();
    harness.clearRegisteredHooks();
  }
});

test("context manager still estimates tokens and trims old tool results", () => {
  assert.ok(harness.estimateContextTokens([{ role: "user", content: "xin chào thế giới" }]) > 0);
  const trimmed = harness.trimHistoryForModel([{ role: "tool", content: "x".repeat(2000) }]);
  assert.equal(trimmed[0].content.length, 600);
});
