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

test("detectEngines: env vars win over PATH (custom binary paths)", (t) => {
  const stub = stubDir(t, ["my-lightpanda", "my-chrome", "my-h5i"]);
  const m = byId(detectEngines({
    PATH: "",
    LIGHTPANDA_BIN: path.join(stub, "my-lightpanda"),
    BROWSER_EXECUTABLE: path.join(stub, "my-chrome"),
    H5I_BIN: path.join(stub, "my-h5i"),
  }));
  assert.equal(m.lightpanda.bin, path.join(stub, "my-lightpanda"));
  assert.equal(m.chrome.bin, path.join(stub, "my-chrome"));
  assert.equal(m.h5i.bin, path.join(stub, "my-h5i"));
  assert.ok(m.lightpanda.available && m.chrome.available && m.h5i.available);
});
