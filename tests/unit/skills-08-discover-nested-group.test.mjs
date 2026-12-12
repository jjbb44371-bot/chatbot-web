import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { discoverSkills } from "../../coding-agent/src/services/skills.js";

test("discoverSkills finds SKILL.md nested in a group folder teams/<id>/", (t) => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "cb-skillnest-")));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const dir = path.join(root, ".coding-agent", "skills", "teams", "zz-unit-team");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "SKILL.md"), "---\nname: zz-unit-team\ndescription: Grouped fixture\n---\nTeam body\n");
  const found = discoverSkills(root).find((s) => s.id === "zz-unit-team");
  assert.ok(found, "grouped skill not discovered");
  assert.equal(found.name, "zz-unit-team");
  assert.equal(found.baseDir, dir);
  // the group folder itself must not be registered as a skill
  assert.ok(!discoverSkills(root).some((s) => s.id === "teams"));
});
