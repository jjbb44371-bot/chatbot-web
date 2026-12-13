import { Injectable } from "@nestjs/common";
import * as crypto from "node:crypto";
import { LegacyCoreService } from "../../common/legacy-core.service";

export interface ServiceResult {
  status: number;
  body: any;
}

/* Chống dò mật khẩu: 5 lần sai trong 10 phút (theo tên đăng nhập + IP)
   thì khóa đăng nhập 15 phút kể từ lần sai cuối. Mọi lần thử đều được
   ghi vào bảng auth_login_attempts và tự dọn sau 24 giờ. */
const MAX_FAILURES = 5;
const FAILURE_WINDOW_MS = 10 * 60 * 1000;
const LOCK_MS = 15 * 60 * 1000;

function isoNow(): string {
  return new Date().toISOString().replace(/\.\d+Z$/, "Z");
}

function clientMeta(req: any): { ip: string; userAgent: string } {
  const forwarded = String(req.headers?.["x-forwarded-for"] || "").split(",")[0].trim();
  return {
    ip: req.ip || forwarded || req.socket?.remoteAddress || "",
    userAgent: String(req.headers?.["user-agent"] || ""),
  };
}

function presentedTokenHash(req: any): string {
  const m = String(req.headers?.authorization || "").match(/^Bearer\s+(.+)$/i);
  if (!m) return "";
  return crypto.createHash("sha256").update(m[1].trim()).digest("hex");
}

@Injectable()
export class AuthService {
  constructor(private readonly legacy: LegacyCoreService) {}

  private async authMod(): Promise<any> { return this.legacy.load("src/auth.js"); }
  private async dbMod(): Promise<any> { return this.legacy.load("src/db.js"); }

  private async recordAttempt(bucket: string, username: string, ip: string, success: boolean): Promise<void> {
    const db = await this.dbMod();
    const now = Date.now();
    db.stmtPruneLoginAttempts.run(new Date(now - 24 * 3600 * 1000).toISOString().replace(/\.\d+Z$/, "Z"));
    db.stmtInsertLoginAttempt.run(bucket, username, ip, success ? 1 : 0, isoNow());
  }

  private async lockRemainingMinutes(bucket: string): Promise<number> {
    const db = await this.dbMod();
    const since = new Date(Date.now() - FAILURE_WINDOW_MS).toISOString().replace(/\.\d+Z$/, "Z");
    const rows = db.stmtRecentLoginFailures.all(bucket, since);
    if (rows.length < MAX_FAILURES) return 0;
    const lastFailMs = Date.parse(rows[0].created_at);
    const remainingMs = lastFailMs + LOCK_MS - Date.now();
    return remainingMs > 0 ? Math.ceil(remainingMs / 60000) : 0;
  }

  async register(req: any): Promise<ServiceResult> {
    const auth = await this.authMod();
    const db = await this.dbMod();
    const b = await this.legacy.readJson(req);
    const username = String(b.username || "").trim();
    const password = String(b.password || "");
    if (!auth.validUsername(username) || !auth.validPassword(password, username))
      return { status: 400, body: { code: "invalid_input", detail: "Tên đăng nhập hoặc mật khẩu không hợp lệ" } };
    if (db.stmtGetUserByName.get(username))
      return { status: 409, body: { code: "username_taken", detail: "Tên đăng nhập đã tồn tại" } };
    const info = db.stmtCreateUser.run(username, auth.hashPassword(password), isoNow());
    const user = db.stmtGetUserById.get(Number(info.lastInsertRowid));
    const token = auth.createAuthToken(user.id, clientMeta(req));
    return { status: 201, body: { token, user: auth.publicUser(user) } };
  }

  async login(req: any): Promise<ServiceResult> {
    const auth = await this.authMod();
    const db = await this.dbMod();
    const b = await this.legacy.readJson(req);
    const username = String(b.username || "").trim();
    const password = String(b.password || "");
    const { ip } = clientMeta(req);
    const bucket = `${username.toLowerCase()}|${ip}`;

    const lockMinutes = await this.lockRemainingMinutes(bucket);
    if (lockMinutes > 0)
      return { status: 429, body: { code: "login_locked", detail: `Đăng nhập sai quá nhiều lần. Vui lòng thử lại sau ${lockMinutes} phút.` } };

    const fail = async (): Promise<ServiceResult> => {
      await this.recordAttempt(bucket, username.toLowerCase(), ip, false);
      return { status: 401, body: { code: "invalid_credentials", detail: "Tên đăng nhập hoặc mật khẩu không đúng" } };
    };

    if (!auth.validUsername(username) || !auth.validPassword(password, username)) return fail();
    const user = db.stmtGetUserByName.get(username);
    if (!user) {
      auth.verifyPassword(password, auth.DUMMY_PASSWORD_HASH); // đều đặn thời gian phản hồi
      return fail();
    }
    if (!auth.verifyPassword(password, user.password_hash)) return fail();

    db.stmtClearLoginAttempts.run(bucket);
    await this.recordAttempt(bucket, username.toLowerCase(), ip, true);
    const token = auth.createAuthToken(user.id, clientMeta(req));
    return { status: 200, body: { token, user: auth.publicUser(user) } };
  }

  async logout(req: any): Promise<ServiceResult> {
    const auth = await this.authMod();
    auth.revokePresentedToken(req);
    return { status: 200, body: { ok: true } };
  }

  me(user: any): ServiceResult {
    return { status: 200, body: { user: { id: user.id, username: user.username } } };
  }

  async listTokens(req: any, user: any): Promise<ServiceResult> {
    const db = await this.dbMod();
    const currentHash = presentedTokenHash(req);
    const now = isoNow();
    const tokens = db.stmtListUserTokens.all(user.id)
      .filter((t: any) => t.expires_at > now)
      .map((t: any) => ({
        id: t.token,
        createdAt: t.created_at,
        expiresAt: t.expires_at,
        lastUsedAt: t.last_used_at || null,
        ip: t.ip || "",
        userAgent: t.user_agent || "",
        current: t.token === currentHash,
      }));
    return { status: 200, body: { tokens } };
  }

  async revokeToken(user: any, tokenId: string): Promise<ServiceResult> {
    const db = await this.dbMod();
    const info = db.stmtDeleteUserToken.run(String(tokenId || ""), user.id);
    if (!info.changes)
      return { status: 404, body: { detail: "Không tìm thấy phiên đăng nhập" } };
    return { status: 200, body: { ok: true } };
  }

  async logoutAll(req: any, user: any): Promise<ServiceResult> {
    const db = await this.dbMod();
    db.stmtDeleteOtherUserTokens.run(user.id, presentedTokenHash(req));
    return { status: 200, body: { ok: true } };
  }

  async changePassword(req: any, user: any): Promise<ServiceResult> {
    const auth = await this.authMod();
    const db = await this.dbMod();
    const b = await this.legacy.readJson(req);
    const row = db.stmtGetUserById.get(user.id);
    if (!row || !auth.verifyPassword(String(b.currentPassword || ""), row.password_hash))
      return { status: 401, body: { code: "invalid_credentials", detail: "Mật khẩu hiện tại không đúng" } };
    const next = String(b.newPassword || "");
    if (!auth.validPassword(next, row.username))
      return { status: 400, body: { code: "invalid_input", detail: "Mật khẩu mới không hợp lệ" } };
    db.stmtUpdateUserPassword.run(auth.hashPassword(next), user.id);
    db.stmtDeleteOtherUserTokens.run(user.id, presentedTokenHash(req));
    return { status: 200, body: { ok: true } };
  }
}
