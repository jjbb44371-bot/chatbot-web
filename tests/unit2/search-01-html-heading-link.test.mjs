import { test } from "node:test";
import assert from "node:assert/strict";
import { htmlToText, isPrivateHost } from "../../coding-agent/src/services/search.js";

test("htmlToText markdown: heading hashes and link markdown; text mode drops both", () => {
  const html = '<html><head><title>My Title</title></head><body><h1>Head</h1><p>See <a href="https://example.com/docs">the docs</a> now.</p></body></html>';
  const md = htmlToText(html, true);
  assert.equal(md.title, "My Title");
  assert.match(md.content, /# Head/);
  assert.match(md.content, /\[the docs\]\(https:\/\/example\.com\/docs\)/);
  const tx = htmlToText(html, false);
  assert.match(tx.content, /Head/);
  assert.ok(!tx.content.includes("# Head"), tx.content);
  assert.ok(!tx.content.includes("[the docs]"), tx.content);
  assert.match(tx.content, /the docs/);
});
