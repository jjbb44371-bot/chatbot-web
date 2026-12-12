import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { detectEngines, chooseEngine, ENGINE_ORDER } from "../../coding-agent/src/services/browser.js";
function stubDir(t, names2) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "cb-u2-stub-")));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const nm of names2) fs.writeFileSync(path.join(dir, nm), "#!/bin/sh\\nexit 0\\n");
  return dir;
}
const byId = (list) => Object.fromEntries(list.map((d) => [d.id, d]));

test("chooseEngine auto priority: chrome > lightpanda > obscura > h5i; none -> null; blank -> auto", () => {
  assert.equal(chooseEngine("auto", ["h5i", "obscura", "lightpanda", "chrome"]), "chrome");
  assert.equal(chooseEngine("auto", ["h5i", "obscura", "lightpanda"]), "lightpanda");
  assert.equal(chooseEngine("auto", ["h5i", "obscura"]), "obscura");
  assert.equal(chooseEngine("auto", ["h5i"]), "h5i");
  assert.equal(chooseEngine("auto", []), null);
  assert.equal(chooseEngine("", ["h5i"]), "h5i");
  assert.equal(chooseEngine(undefined, ["h5i"]), "h5i");
  assert.equal(chooseEngine(" AUTO ", ["lightpanda"]), "lightpanda");
});
