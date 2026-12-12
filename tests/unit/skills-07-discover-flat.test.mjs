import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { discoverSkills } from "../../coding-agent/src/services/skills.js";

test("discoverSkills finds a flat <id>.md file (OpenCode-compatible shape)", (t) => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "cb-skillflat-")));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const base = path.join(root, ".coding-agent", "skills");
  fs.mkdirSync(base, { recursive: true });
  fs.writeFileSync(path.join(base, "zz-unit-flat.md"), "---\nname: zz-unit-flat\ndescription: Flat fixture\n---\nFlat body\n");
  fs.writeFileSync(path.join(base, "zz-unit-plain.txt"), "not a skill, wrong extension");
  const all = discoverSkills(root);
  const found = all.find((s) => s.id === "zz-unit-flat");
  assert.ok(found, "flat skill not discovered");
  assert.equal(found.description, "Flat fixture");
  assert.equal(found.scope, "project");
  assert.ok(!all.some((s) => s.id === "zz-unit-plain"), ".txt file must not be discovered as a skill");
});
