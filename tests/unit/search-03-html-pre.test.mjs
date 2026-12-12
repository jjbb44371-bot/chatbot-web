import { test } from "node:test";
import assert from "node:assert/strict";
import { htmlToText } from "../../coding-agent/src/services/search.js";

const HTML = "<body><p>intro</p><pre>line one\n  indented line\n\ttabbed line\nline four</pre><p>outro</p></body>";

test("pre content keeps its exact lines (indentation and tabs) in text mode", () => {
  const { content } = htmlToText(HTML, false);
  assert.ok(content.includes("line one\n  indented line\n\ttabbed line\nline four"), content);
});

test("pre is fenced as a code block in markdown mode, still line-faithful inside", () => {
  const { content } = htmlToText(HTML, true);
  assert.match(content, /```\nline one\n {2}indented line\n\ttabbed line\nline four\n```/);
});

test("surrounding paragraphs survive around the pre block", () => {
  const { content } = htmlToText(HTML, true);
  assert.match(content, /intro/);
  assert.match(content, /outro/);
});
