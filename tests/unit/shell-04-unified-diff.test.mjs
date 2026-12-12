import { test } from "node:test";
import assert from "node:assert/strict";
import { makeUnifiedDiff } from "../../coding-agent/src/agent/tools.js";

test("a changed line produces @@ hunk headers and -/+ lines", () => {
  const diff = makeUnifiedDiff("alpha\nbeta\ngamma\n", "alpha\nBETA\ngamma\n", "f.txt");
  assert.match(diff, /@@ -\d+(,\d+)? \+\d+(,\d+)? @@/);
  assert.match(diff, /^-beta$/m);
  assert.match(diff, /^\+BETA$/m);
  assert.match(diff, /^ alpha$/m);
});

test("pure addition diff has only + lines in the hunk", () => {
  const diff = makeUnifiedDiff("", "new1\nnew2\n", "added.txt");
  assert.match(diff, /@@/);
  assert.match(diff, /^\+new1$/m);
  assert.match(diff, /^\+new2$/m);
  assert.ok(!/^-new1$/m.test(diff), diff);
});

test("pure deletion diff has only - lines in the hunk", () => {
  const diff = makeUnifiedDiff("gone1\ngone2\n", "", "removed.txt");
  assert.match(diff, /@@/);
  assert.match(diff, /^-gone1$/m);
  assert.match(diff, /^-gone2$/m);
  assert.ok(!/^\+gone1$/m.test(diff), diff);
});

test("identical texts diff to just the ---/+++ header lines, no @@", () => {
  const diff = makeUnifiedDiff("same\n", "same\n", "same.txt");
  assert.ok(!diff.includes("@@"), diff);
  assert.match(diff, /---/);
  assert.match(diff, /\+\+\+/);
});
