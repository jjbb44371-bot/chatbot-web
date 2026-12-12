import { test } from "node:test";
import assert from "node:assert/strict";
import { htmlToText, isPrivateHost } from "../../coding-agent/src/services/search.js";

test("htmlToText: nav/script/style/form/header/footer/button content is skipped", () => {
  const html = "<body><nav>NAVX</nav><script>var SCRIPTX=1;</script><style>.STYLEX{}</style><form>FORMX</form><header>HEADERX</header><footer>FOOTERX</footer><button>BUTTONX</button><p>KEEPME</p></body>";
  const out = htmlToText(html, true);
  assert.match(out.content, /KEEPME/);
  for (const bad of ["NAVX", "SCRIPTX", "STYLEX", "FORMX", "HEADERX", "FOOTERX", "BUTTONX"])
    assert.ok(!out.content.includes(bad), bad + " leaked into: " + out.content);
});
