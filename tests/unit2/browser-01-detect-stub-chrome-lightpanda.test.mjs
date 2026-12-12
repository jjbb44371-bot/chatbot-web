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

test("detectEngines finds chromium + lightpanda stubs on a fake PATH, in canonical order", (t) => {
  const stub = stubDir(t, ["chromium", "lightpanda"]);
  const found = detectEngines({ PATH: stub });
  assert.deepEqual(found.map((d) => d.id), ENGINE_ORDER);
  const m = byId(found);
  assert.equal(m.chrome.available, true);
  assert.equal(m.chrome.bin, path.join(stub, "chromium"));
  assert.equal(m.lightpanda.available, true);
  assert.equal(m.lightpanda.bin, path.join(stub, "lightpanda"));
  assert.equal(m.obscura.available, false);
  assert.equal(m.obscura.bin, null);
  assert.equal(m.h5i.available, false);
});
