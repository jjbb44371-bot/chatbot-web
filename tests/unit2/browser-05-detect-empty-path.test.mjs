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

test("detectEngines with an empty PATH dir reports all four engines unavailable", (t) => {
  const stub = stubDir(t, []);
  const found = detectEngines({ PATH: stub });
  assert.deepEqual(found.map((d) => d.id), ["chrome", "lightpanda", "obscura", "h5i"]);
  for (const d of found) {
    assert.equal(d.available, false, d.id);
    assert.equal(d.bin, null, d.id);
    assert.ok(d.hint.length > 10, d.id);
  }
});
