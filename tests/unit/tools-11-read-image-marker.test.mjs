import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { readTool } from "../../coding-agent/src/agent/tools.js";

function tmpRoot(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "cb-readimg-")));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}

test("reading a .png returns the __CODING_IMAGE__ base64 marker", async (t) => {
  const root = tmpRoot(t);
  const bytes = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3]);
  fs.writeFileSync(path.join(root, "pic.png"), bytes);
  const out = await readTool(root, { path: "pic.png" });
  assert.equal(out, `__CODING_IMAGE__:image/png:${bytes.toString("base64")}`);
});

test("jpg/webp/gif extensions map to their mime types in the marker", async (t) => {
  const root = tmpRoot(t);
  fs.writeFileSync(path.join(root, "a.JPG"), Buffer.from("jpgbytes"));
  fs.writeFileSync(path.join(root, "b.webp"), Buffer.from("webpbytes"));
  fs.writeFileSync(path.join(root, "c.gif"), Buffer.from("gifbytes"));
  assert.match(await readTool(root, { path: "a.JPG" }), /__CODING_IMAGE__:image\/jpeg:/);
  assert.match(await readTool(root, { path: "b.webp" }), /^__CODING_IMAGE__:image\/webp:/);
  assert.match(await readTool(root, { path: "c.gif" }), /^__CODING_IMAGE__:image\/gif:/);
});
