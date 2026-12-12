import { test } from "node:test";
import assert from "node:assert/strict";
import { isPrivateHost } from "../../coding-agent/src/services/search.js";

test("loopback and unspecified hosts are private", () => {
  for (const h of ["localhost", "LOCALHOST", "::1", "[::1]", "0.0.0.0", "127.0.0.1", "127.50.0.9"])
    assert.equal(isPrivateHost(h), true, h);
});

test("RFC1918 ranges are private (10/8, 172.16/12, 192.168/16)", () => {
  for (const h of ["10.0.0.1", "10.255.255.255", "172.16.0.1", "172.20.5.5", "172.31.255.1", "192.168.0.1", "192.168.100.200"])
    assert.equal(isPrivateHost(h), true, h);
});

test("link-local / cloud-metadata range 169.254/16 is private", () => {
  assert.equal(isPrivateHost("169.254.169.254"), true);
  assert.equal(isPrivateHost("169.254.0.1"), true);
});

test(".local and .internal suffixes are private", () => {
  assert.equal(isPrivateHost("printer.local"), true);
  assert.equal(isPrivateHost("api.internal"), true);
  assert.equal(isPrivateHost("deep.sub.local"), true);
});

test("public hosts are not private (incl. just-outside-boundary IPs)", () => {
  for (const h of ["example.com", "8.8.8.8", "1.1.1.1", "172.15.0.1", "172.32.0.1", "192.167.0.1", "11.0.0.1", "169.253.0.1", "local.test", "notlocalhost.com"])
    assert.equal(isPrivateHost(h), false, h);
  assert.equal(isPrivateHost(""), false);
  assert.equal(isPrivateHost(null), false);
});
