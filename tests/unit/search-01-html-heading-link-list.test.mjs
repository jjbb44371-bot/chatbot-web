import { test } from "node:test";
import assert from "node:assert/strict";
import { htmlToText } from "../../coding-agent/src/services/search.js";

const HTML = `<html><head><title>Doc Title</title></head><body>
<h1>Main</h1><h3>Sub section</h3>
<p>See <a href="https://example.com/page">the page</a> and <strong>bold</strong> <em>italic</em> <code>code()</code>.</p>
<ul><li>first</li><li>second</li></ul>
<ol><li>step one</li><li>step two</li></ol>
</body></html>`;

test("markdown mode: headings become # lines, <title> is extracted", () => {
  const { title, content } = htmlToText(HTML, true);
  assert.equal(title, "Doc Title");
  assert.match(content, /^# Main$/m);
  assert.match(content, /^### Sub section$/m);
});

test("markdown mode: links/strong/em/code keep their markup", () => {
  const { content } = htmlToText(HTML, true);
  assert.match(content, /\[the page\]\(https:\/\/example\.com\/page\)/);
  assert.match(content, /\*\*bold\*\*/);
  assert.match(content, /\*italic\*/);
  assert.match(content, /`code\(\)`/);
});

test("lists become '- item' lines in both modes; text mode drops markdown markup", () => {
  const md = htmlToText(HTML, true).content;
  assert.match(md, /^- first$/m);
  assert.match(md, /^- second$/m);
  assert.match(md, /^- step one$/m);
  const txt = htmlToText(HTML, false).content;
  assert.match(txt, /^- first$/m);
  assert.ok(txt.includes("the page"));
  assert.ok(!txt.includes("**bold**"), txt);
  assert.ok(!txt.includes("# Main"), txt);
});
