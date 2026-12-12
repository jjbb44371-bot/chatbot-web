import { test } from "node:test";
import assert from "node:assert/strict";
import { htmlToText, isPrivateHost } from "../../coding-agent/src/services/search.js";

test("htmlToText: table rows join cells with ' | '", () => {
  const out = htmlToText("<body><table><tr><th>Name</th><th>Age</th></tr><tr><td>Ada</td><td>36</td></tr></table></body>", true);
  assert.match(out.content, /Name \| Age/);
  assert.match(out.content, /Ada \| 36/);
});
