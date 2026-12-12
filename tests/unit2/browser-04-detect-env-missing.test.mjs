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

test("detectEngines: env pointing at a missing file means unavailable with an explanatory hint", (t) => {
  const stub = stubDir(t, []);
  const m = byId(detectEngines({
    PATH: stub,
    LIGHTPANDA_BIN: "/definitely/missing/lightpanda-x",
    BROWSER_EXECUTABLE: "/definitely/missing/chrome-x",
  }));
  assert.equal(m.lightpanda.available, false);
  assert.equal(m.lightpanda.bin, null);
  assert.match(m.lightpanda.hint, /không tồn tại/);
  assert.match(m.lightpanda.hint, /LIGHTPANDA_BIN=\/definitely\/missing\/lightpanda-x/);
  assert.equal(m.chrome.available, false);
  assert.match(m.chrome.hint, /không tồn tại/);
});
