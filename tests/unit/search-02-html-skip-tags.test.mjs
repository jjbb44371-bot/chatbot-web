import { test } from "node:test";
import assert from "node:assert/strict";
import { htmlToText } from "../../coding-agent/src/services/search.js";

test("script/style/nav/header/footer/form/button/select content is skipped", () => {
  const html = `<html><head><title>T</title><style>.x{color:red}</style></head><body>
  <header>HEADER-TEXT</header>
  <nav>NAV-TEXT</nav>
  <main><p>Real article paragraph.</p></main>
  <form><label>Form label</label><input value="form-value"><button>Submit btn</button><select><option>Opt</option></select><textarea>ta</textarea></form>
  <footer>FOOTER-TEXT</footer>
  <script>var secret = "SCRIPT-TEXT";</script>
  <noscript>NOSCRIPT-TEXT</noscript>
  </body></html>`;
  const { content } = htmlToText(html, true);
  assert.match(content, /Real article paragraph\./);
  for (const banned of ["HEADER-TEXT", "NAV-TEXT", "FOOTER-TEXT", "SCRIPT-TEXT", "NOSCRIPT-TEXT", "Form label", "Submit btn", "form-value"])
    assert.ok(!content.includes(banned), `must skip: ${banned}\n${content}`);
});

test("page without <body> still converts, and empty input yields empty result", () => {
  assert.match(htmlToText("<p>fragment paragraph</p>", true).content, /fragment paragraph/);
  assert.deepEqual(htmlToText("", true), { title: "", content: "" });
  assert.deepEqual(htmlToText(null, false), { title: "", content: "" });
});
