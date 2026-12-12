import { test } from "node:test";
import assert from "node:assert/strict";
import { htmlToText, isPrivateHost } from "../../coding-agent/src/services/search.js";

test("htmlToText: ul/ol items render as '- item' lines", () => {
  const out = htmlToText("<body><ul><li>apple</li><li>banana</li></ul><ol><li>first</li><li>second</li></ol></body>", true);
  assert.match(out.content, /- apple/);
  assert.match(out.content, /- banana/);
  assert.match(out.content, /- first/);
  assert.match(out.content, /- second/);
});
