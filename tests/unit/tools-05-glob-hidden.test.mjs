import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { globTool } from "../../coding-agent/src/agent/tools.js";

function tmpRoot(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "cb-hidden-")));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}

test("hidden files are skipped by default and included with hidden:true", (t) => {
  const root = tmpRoot(t);
  fs.mkdirSync(path.join(root, ".config"), { recursive: true });
  fs.writeFileSync(path.join(root, ".hidden.js"), "h");
  fs.writeFileSync(path.join(root, ".config/inner.js"), "i");
  fs.writeFileSync(path.join(root, "visible.js"), "v");
  const def = globTool(root, { pattern: "*.js" });
  assert.ok(def.includes("visible.js"), def);
  assert.ok(!def.includes(".hidden.js"), def);
  const hid = globTool(root, { pattern: "*.js", hidden: true });
  assert.ok(hid.includes(".hidden.js"), hid);
  assert.ok(hid.includes(".config/inner.js"), hid);
});

test("hidden accepts the string 'true' as well", (t) => {
  const root = tmpRoot(t);
  fs.writeFileSync(path.join(root, ".dot.js"), "h");
  assert.match(globTool(root, { pattern: "*.js", hidden: "true" }), /\.dot\.js/);
  assert.equal(globTool(root, { pattern: "*.js", hidden: "false" }), "Không tìm thấy file nào khớp mẫu.");
});
