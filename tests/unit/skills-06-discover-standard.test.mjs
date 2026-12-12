import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { discoverSkills } from "../../coding-agent/src/services/skills.js";

test("discoverSkills finds a standard <id>/SKILL.md under .coding-agent/skills", (t) => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "cb-skillstd-")));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const dir = path.join(root, ".coding-agent", "skills", "zz-unit-std");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "SKILL.md"), "---\nname: zz-unit-std\ndescription: Standard fixture\n---\nStd body\n");
  const found = discoverSkills(root).find((s) => s.id === "zz-unit-std");
  assert.ok(found, "skill not discovered");
  assert.equal(found.name, "zz-unit-std");
  assert.equal(found.description, "Standard fixture");
  assert.equal(found.scope, "project");
  assert.equal(found.baseDir, dir);
  assert.deepEqual(found.warnings, []);
});
