import { test } from "node:test";
import assert from "node:assert/strict";
import { htmlToText, isPrivateHost } from "../../coding-agent/src/services/search.js";

test("htmlToText: pre keeps internal newlines (fenced in markdown, plain in text)", () => {
  const html = "<body><pre>line1\nline2\n  indented3</pre></body>";
  const fence = "\u0060\u0060\u0060";
  const md = htmlToText(html, true);
  assert.ok(md.content.includes(fence + "\nline1\nline2\n  indented3\n" + fence), md.content);
  const tx = htmlToText(html, false);
  assert.ok(tx.content.includes("line1\nline2\n  indented3"), tx.content);
  assert.ok(!tx.content.includes(fence), tx.content);
});
