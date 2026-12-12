import { test } from "node:test";
import assert from "node:assert/strict";
import { shellJoin } from "../../coding-agent/src/agent/tools.js";

test("shell-safe tokens are left unquoted", () => {
  assert.equal(shellJoin(["node", "--check", "src/server.js"]), "node --check src/server.js");
  assert.equal(shellJoin(["echo", "hello-world_1", "a/b.txt", "k=v", "x:y,z"]), "echo hello-world_1 a/b.txt k=v x:y,z");
});

test("tokens with spaces or shell metachars are single-quoted", () => {
  assert.equal(shellJoin(["echo", "a b"]), "echo 'a b'");
  assert.equal(shellJoin(["echo", "$HOME"]), "echo '$HOME'");
  assert.equal(shellJoin(["sh", "-c", "x; rm -rf /"]), "sh -c 'x; rm -rf /'");
  assert.equal(shellJoin(["echo", ""]), "echo ''");
});

test("embedded single quotes are escaped POSIX-style", () => {
  assert.equal(shellJoin(["echo", "it's"]), "echo 'it'\\''s'");
});

test("non-string tokens are stringified first", () => {
  assert.equal(shellJoin(["sleep", 3]), "sleep 3");
  assert.equal(shellJoin([]), "");
});
