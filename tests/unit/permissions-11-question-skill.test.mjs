import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluatePermission } from "../../coding-agent/src/agent/permissions.js";

test("question tool is allowed for every profile and mode", () => {
  for (const profile of ["explore", "plan", "build"])
    for (const mode of ["ask", "auto", "accept"]) {
      const r = evaluatePermission("question", { question: "Which file?" }, { profile, mode, workspaceRoot: "/workspace/project" });
      assert.equal(r.effect, "allow", `${profile}/${mode}`);
      assert.equal(r.resource, "Which file?");
    }
});

test("skill tool is allowed (resource is the skill id)", () => {
  for (const mode of ["ask", "auto", "accept"]) {
    const r = evaluatePermission("skill", { id: "my-skill" }, { profile: "build", mode, workspaceRoot: "/workspace/project" });
    assert.equal(r.effect, "allow");
    assert.equal(r.resource, "my-skill");
  }
});

test("websearch/webfetch are allowed in every mode (resource query/url)", () => {
  for (const mode of ["ask", "auto", "accept"]) {
    assert.equal(evaluatePermission("websearch", { query: "node 24" }, { profile: "explore", mode, workspaceRoot: "/ws" }).effect, "allow");
    const f = evaluatePermission("webfetch", { url: "https://example.com" }, { profile: "explore", mode, workspaceRoot: "/ws" });
    assert.equal(f.effect, "allow");
    assert.equal(f.resource, "https://example.com");
  }
});
