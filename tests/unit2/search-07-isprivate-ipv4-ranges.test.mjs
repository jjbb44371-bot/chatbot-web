import { test } from "node:test";
import assert from "node:assert/strict";
import { htmlToText, isPrivateHost } from "../../coding-agent/src/services/search.js";

test("isPrivateHost IPv4 ranges incl. 172.16-31 boundaries", () => {
  for (const h of ["127.0.0.1", "127.5.5.5", "10.0.0.1", "10.255.0.9", "172.16.0.1", "172.20.1.1", "172.31.255.1", "192.168.0.1", "192.168.1.20", "169.254.0.1", "169.254.169.254"])
    assert.equal(isPrivateHost(h), true, h);
  for (const h of ["172.15.0.1", "172.32.0.1", "172.100.0.1", "192.169.0.1", "11.0.0.1", "126.0.0.1", "8.8.8.8", "1.1.1.1"])
    assert.equal(isPrivateHost(h), false, h);
});
