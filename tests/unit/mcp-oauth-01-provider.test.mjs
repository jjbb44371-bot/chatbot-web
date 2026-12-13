import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cb-mcp-oauth-"));
process.env.MCP_OAUTH_DIR = dir;
const mod = await import("../../coding-agent/src/services/mcp-oauth.js");
after(() => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} });

test("oauthConfigFor: chỉ bật khi khai oauth, mặc định cổng 19876", () => {
  assert.equal(mod.oauthConfigFor({ name: "x" }), null);
  assert.equal(mod.oauthConfigFor({ name: "x", oauth: false }), null);
  const on = mod.oauthConfigFor({ name: "x", oauth: true });
  assert.equal(on.redirectPort, 19876);
  assert.equal(on.clientId, "");
  const custom = mod.oauthConfigFor({ name: "x", oauth: { clientId: "cid", scope: "read" } });
  assert.equal(custom.clientId, "cid");
  assert.equal(custom.scope, "read");
});

test("state có dạng <server>.<nonce> và parse ngược được", () => {
  const s = mod.buildOAuthState("myserver");
  const parsed = mod.parseOAuthCallbackState(s);
  assert.equal(parsed.server, "myserver");
  assert.ok(parsed.nonce.length >= 16);
  assert.equal(mod.parseOAuthCallbackState("không-có-dấu-chấm"), null);
  assert.equal(mod.parseOAuthCallbackState(""), null);
});

test("provider lưu token/client/verifier theo issuer và đọc lại nhất quán", async () => {
  const issuer = "https://auth.example.com";
  const p = new mod.FileOAuthProvider("srv1", { clientId: "cid", clientSecret: "sec" });
  assert.equal(p.redirectUrl, "http://127.0.0.1:19876/callback");
  assert.match(p.clientMetadata.redirect_uris[0], /127\.0\.0\.1:19876\/callback/);

  assert.throws(() => p.codeVerifier(), /PKCE/);
  p.saveCodeVerifier("verifier-abc");
  assert.equal(p.codeVerifier(), "verifier-abc");

  assert.equal(p.clientInformation({ issuer }).client_id, "cid");
  p.saveClientInformation({ client_id: "dyn-1" }, { issuer });
  assert.equal(p.clientInformation({ issuer }).client_id, "dyn-1");
  assert.equal(p.clientInformation().client_id, "cid", "không ctx: về thông tin tĩnh của cấu hình");

  p.saveTokens({ access_token: "at-1", token_type: "Bearer" }, { issuer });
  assert.equal(p.tokens({ issuer }).access_token, "at-1");
  assert.equal(p.tokens().access_token, "at-1", "không ctx: token mới nhất");

  const state = p.state();
  assert.equal(p.peekState(), state);
  assert.equal(mod.parseOAuthCallbackState(state).server, "srv1");

  p.invalidateCredentials("tokens");
  assert.equal(p.tokens(), undefined);
  assert.equal(p.clientInformation({ issuer }).client_id, "dyn-1", "xoá token không xoá client");

  const file = path.join(dir, "srv1.json");
  assert.equal(fs.statSync(file).mode & 0o777, 0o600, "file chứa token phải quyền 0600");
});

test("provider mới đọc lại đúng dữ liệu đã lưu trên đĩa", () => {
  const p1 = new mod.FileOAuthProvider("srv2", {});
  p1.saveTokens({ access_token: "at-2", token_type: "Bearer" }, { issuer: "https://a.example" });
  p1.redirectToAuthorization(new URL("https://auth.example/authorize?x=1"));
  const p2 = new mod.FileOAuthProvider("srv2", {});
  assert.equal(p2.tokens().access_token, "at-2");
  assert.match(p2.lastAuthorizationUrl(), /auth\.example\/authorize/);
});
