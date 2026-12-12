import { test } from "node:test";
import assert from "node:assert/strict";
import { htmlToText, isPrivateHost } from "../../coding-agent/src/services/search.js";

test("htmlToText decodes entities (&amp; &#39; &quot; &lt; &gt; numeric)", () => {
  const html = "<html><head><title>Fish &amp; Chips</title></head><body><p>Tom &amp; Jerry &#39;quoted&#39; &quot;dq&quot; &lt;tag&gt; &#x41;BC</p></body></html>";
  const out = htmlToText(html, true);
  assert.equal(out.title, "Fish & Chips");
  assert.match(out.content, /Tom & Jerry 'quoted' "dq" <tag> ABC/);
});
