"use strict";
/* ===== OAuth cho MCP Streamable HTTP (SDK v2 OAuthClientProvider) =====
   Luồng: transport gắn authProvider này; khi máy chủ trả 401, SDK gọi
   redirectToAuthorization(url) rồi ném UnauthorizedError — URL ủy quyền
   được lưu lại và hiển thị qua GET /api/coding/mcp/status (trường
   authUrl) để chủ máy chủ mở trình duyệt ủy quyền. Sau đó authorization
   server chuyển về redirect_uri cục bộ (mặc định
   http://127.0.0.1:19876/callback?code=...&state=<server>.<nonce>);
   listener trong mcp-client.js nhận mã, đối chiếu state rồi gọi
   transport.finishAuth(code) và kết nối lại.
   Mọi thông tin xác thực (client đã đăng ký, token, PKCE verifier, state)
   lưu trong data/mcp-oauth/<server>.json của coding-agent (ngoài git,
   quyền file 0600), tách theo issuer của authorization server. */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const OAUTH_STORAGE_DIR = process.env.MCP_OAUTH_DIR
  || path.join(__dirname, "..", "..", "..", "data", "mcp-oauth");
export const DEFAULT_OAUTH_PORT = 19876;

/* Trạng thái OAuth có dạng "<server>.<nonce>" để callback nhận diện máy
   chủ và đối chiếu nonce; parse thuần để kiểm thử độc lập. */
export function buildOAuthState(serverName) {
  return `${serverName}.${crypto.randomBytes(12).toString("hex")}`;
}
export function parseOAuthCallbackState(state) {
  const s = String(state || "");
  const dot = s.indexOf(".");
  if (dot <= 0 || dot === s.length - 1) return null;
  return { server: s.slice(0, dot), nonce: s.slice(dot + 1) };
}

/* Cấu hình OAuth bật khi khai { oauth: true } hoặc { oauth: {...} } trong
   mcp.json; oauth:false hoặc không khai thì tắt (giữ nguyên header env:). */
export function oauthConfigFor(cfg) {
  if (!cfg || cfg.oauth === false || cfg.oauth == null) return null;
  const o = typeof cfg.oauth === "object" ? cfg.oauth : {};
  return {
    clientId: typeof o.clientId === "string" ? o.clientId : "",
    clientSecret: typeof o.clientSecret === "string" ? o.clientSecret : "",
    scope: typeof o.scope === "string" ? o.scope : "",
    redirectPort: Number(o.redirectPort) > 0 ? Number(o.redirectPort) : DEFAULT_OAUTH_PORT,
    redirectUrl: typeof o.redirectUrl === "string" && o.redirectUrl ? o.redirectUrl : "",
  };
}

export class FileOAuthProvider {
  constructor(serverName, cfg = {}) {
    this.serverName = String(serverName);
    this.cfg = oauthConfigFor({ oauth: cfg.oauth !== undefined ? cfg.oauth : cfg }) || {
      clientId: cfg.clientId || "", clientSecret: cfg.clientSecret || "",
      scope: cfg.scope || "", redirectPort: cfg.redirectPort || DEFAULT_OAUTH_PORT,
      redirectUrl: cfg.redirectUrl || "",
    };
    this.filePath = path.join(OAUTH_STORAGE_DIR, `${this.serverName.replace(/[^A-Za-z0-9_.-]/g, "_")}.json`);
    this.pendingAuthUrl = "";
    this._store = null;
  }

  get redirectUrl() {
    return this.cfg.redirectUrl || `http://127.0.0.1:${this.cfg.redirectPort}/callback`;
  }

  get clientMetadata() {
    return {
      client_name: "chatbot-coding-agent",
      redirect_uris: [this.redirectUrl],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: this.cfg.clientSecret ? "client_secret_post" : "none",
      ...(this.cfg.scope ? { scope: this.cfg.scope } : {}),
    };
  }

  _load() {
    if (this._store) return this._store;
    try { this._store = JSON.parse(fs.readFileSync(this.filePath, "utf8")); }
    catch { this._store = {}; }
    if (typeof this._store !== "object" || !this._store) this._store = {};
    return this._store;
  }

  _save() {
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true, mode: 0o700 });
      fs.writeFileSync(this.filePath, JSON.stringify(this._store), { mode: 0o600 });
    } catch {}
  }

  _entry(ctx) {
    const store = this._load();
    if (!store.issuers || typeof store.issuers !== "object") store.issuers = {};
    const key = ctx?.issuer ? String(ctx.issuer) : "__default__";
    if (!store.issuers[key]) store.issuers[key] = {};
    return store.issuers[key];
  }

  state() {
    const store = this._load();
    if (!store.state) {
      store.state = buildOAuthState(this.serverName);
      this._save();
    }
    return store.state;
  }

  peekState() {
    return this._load().state || "";
  }

  clientInformation(ctx) {
    const stored = this._entry(ctx).clientInformation;
    if (stored) return stored;
    if (this.cfg.clientId)
      return { client_id: this.cfg.clientId, ...(this.cfg.clientSecret ? { client_secret: this.cfg.clientSecret } : {}) };
    return undefined;
  }

  saveClientInformation(info, ctx) {
    this._entry(ctx).clientInformation = info;
    this._save();
  }

  tokens(ctx) {
    const store = this._load();
    const issuers = store.issuers && typeof store.issuers === "object" ? store.issuers : {};
    if (ctx?.issuer) return issuers[String(ctx.issuer)]?.tokens || undefined;
    let newest = null;
    for (const e of Object.values(issuers)) {
      if (e?.tokens && (!newest || (e.tokensSavedAt || 0) >= (newest.tokensSavedAt || 0))) newest = e;
    }
    return newest?.tokens || undefined;
  }

  saveTokens(tokens, ctx) {
    const entry = this._entry(ctx);
    entry.tokens = tokens;
    entry.tokensSavedAt = Date.now();
    this._save();
  }

  redirectToAuthorization(authorizationUrl) {
    this.pendingAuthUrl = String(authorizationUrl?.href || authorizationUrl || "");
    const store = this._load();
    store.lastAuthorizationUrl = this.pendingAuthUrl;
    store.lastAuthorizationAt = Date.now();
    this._save();
  }

  lastAuthorizationUrl() {
    return this.pendingAuthUrl || this._load().lastAuthorizationUrl || "";
  }

  saveCodeVerifier(verifier) {
    this._load().codeVerifier = String(verifier || "");
    this._save();
  }

  codeVerifier() {
    const v = this._load().codeVerifier;
    if (!v) throw new Error("Chưa có PKCE code verifier cho OAuth MCP");
    return v;
  }

  invalidateCredentials(scope) {
    const store = this._load();
    if (scope === "all") {
      this._store = {};
      try { fs.unlinkSync(this.filePath); } catch {}
      return;
    }
    const issuers = store.issuers && typeof store.issuers === "object" ? store.issuers : {};
    for (const entry of Object.values(issuers)) {
      if (scope === "client") delete entry.clientInformation;
      if (scope === "tokens") { delete entry.tokens; delete entry.tokensSavedAt; }
    }
    if (scope === "verifier") delete store.codeVerifier;
    if (scope === "discovery") delete store.issuers;
    this._save();
  }

  hasTokens() {
    return !!this.tokens();
  }
}

export function createOAuthProvider(serverName, cfg) {
  const oauth = oauthConfigFor(cfg);
  if (!oauth) return null;
  return new FileOAuthProvider(serverName, oauth);
}
