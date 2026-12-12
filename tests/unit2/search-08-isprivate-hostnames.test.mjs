import { test } from "node:test";
import assert from "node:assert/strict";
import { htmlToText, isPrivateHost } from "../../coding-agent/src/services/search.js";

test("isPrivateHost hostnames: localhost/loopback/.local/.internal blocked, public hosts allowed", () => {
  for (const h of ["localhost", "LOCALHOST", "::1", "[::1]", "0.0.0.0", "printer.local", "svc.internal", "DB.Internal"])
    assert.equal(isPrivateHost(h), true, h);
  for (const h of ["example.com", "sub.example.com", "local", "internal", "my-local.example.com", "localhost.example.com", ""])
    assert.equal(isPrivateHost(h), false, h || "(empty)");
});
