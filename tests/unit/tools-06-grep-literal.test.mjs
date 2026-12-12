import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { grepTool } from "../../coding-agent/src/agent/tools.js";

function tmpRoot(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "cb-grepl-")));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.writeFileSync(path.join(root, "data.txt"), "price is a.b dollars\nprice is axb dollars\na+b literal\n aaab regex\n");
  return root;
}

test("literal mode: '.' matches only a real dot", (t) => {
  const root = tmpRoot(t);
  const lit = grepTool(root, { pattern: "a.b", literal: true });
  assert.match(lit, /data\.txt:1:/);
  assert.ok(!/:2:/.test(lit), lit);
});

test("regex mode (default): '.' matches any single character", (t) => {
  const root = tmpRoot(t);
  const re = grepTool(root, { pattern: "a.b" });
  assert.match(re, /data\.txt:1:/);
  assert.match(re, /data\.txt:2:/);
});

test("literal '+' is escaped, regex '+' quantifies", (t) => {
  const root = tmpRoot(t);
  assert.match(grepTool(root, { pattern: "a+b", literal: true }), /data\.txt:3:/);
  const asRegex = grepTool(root, { pattern: "a+b" });
  assert.match(asRegex, /data\.txt:4:/);
  assert.ok(!/data\.txt:3:/.test(asRegex), asRegex);
});
