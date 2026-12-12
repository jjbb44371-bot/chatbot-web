import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluatePermission } from "../../coding-agent/src/agent/permissions.js";

const ctx = (mode) => ({ mode, profile: "build", workspaceRoot: "/workspace/project" });
const MODES = ["ask", "auto", "accept"];

test("hard-deny: rm -rf / and rm -rf /* in every mode", () => {
  for (const mode of MODES) {
    assert.equal(evaluatePermission("shell", { command: "rm -rf /" }, ctx(mode)).effect, "deny");
    assert.equal(evaluatePermission("shell", { command: "rm -rf /*" }, ctx(mode)).effect, "deny");
    assert.equal(evaluatePermission("shell", { command: "rm -rf ~" }, ctx(mode)).effect, "deny");
  }
});

test("hard-deny: rm -rf of system dirs /etc /usr /bin ...", () => {
  for (const dir of ["/etc", "/usr", "/bin", "/sbin", "/var", "/boot"])
    assert.equal(evaluatePermission("shell", { command: `rm -rf ${dir}` }, ctx("accept")).effect, "deny", dir);
});

test("hard-deny: sudo / su / doas", () => {
  for (const cmd of ["sudo apt update", "su - root", "doas ls"])
    assert.equal(evaluatePermission("shell", { command: cmd }, ctx("accept")).effect, "deny", cmd);
});

test("hard-deny: chmod 777 / chmod -R 777", () => {
  assert.equal(evaluatePermission("shell", { command: "chmod 777 file.sh" }, ctx("accept")).effect, "deny");
  assert.equal(evaluatePermission("shell", { command: "chmod -R 777 ." }, ctx("auto")).effect, "deny");
});
