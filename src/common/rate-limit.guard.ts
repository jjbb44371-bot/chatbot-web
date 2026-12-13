import { CanActivate, ExecutionContext, HttpException, Injectable, SetMetadata } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { FixedWindowRateLimiter, RateLimitSpec } from "./rate-limiter";
import { LegacyCoreService } from "./legacy-core.service";

export const RATE_LIMIT_KEY = "rateLimit";

/* Gắn giới hạn cho một tuyến hoặc cả controller, ví dụ:
   @Throttle({ limit: 3, windowMs: 60_000, keyBy: "user" }) */
export const Throttle = (spec: RateLimitSpec) => SetMetadata(RATE_LIMIT_KEY, spec);

function clientIp(req: any): string {
  const forwarded = String(req.headers?.["x-forwarded-for"] || "").split(",")[0].trim();
  return req.ip || forwarded || req.socket?.remoteAddress || "unknown";
}

/* Guard giới hạn tốc độ toàn cục: chỉ áp dụng khi tuyến có gắn
   @Throttle. Khóa theo IP, theo người dùng đã xác thực, hoặc cả hai. */
@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly limiter = new FixedWindowRateLimiter();

  constructor(
    private readonly reflector: Reflector,
    private readonly legacy: LegacyCoreService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const spec = this.reflector.getAllAndOverride<RateLimitSpec>(RATE_LIMIT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!spec) return true;

    const req = context.switchToHttp().getRequest();
    const res = context.switchToHttp().getResponse();
    const keyBy = spec.keyBy || "ip";
    const ip = clientIp(req);

    let userKey = ip;
    if (keyBy !== "ip") {
      const user = req.user || (await this.legacy.getAuthUser(req));
      if (user?.id) userKey = `u${user.id}`;
    }
    const routeKey = `${req.method} ${(req as any).route?.path || req.path || req.url}`;
    const bucketKey = keyBy === "user" ? `${routeKey}|${userKey}`
      : keyBy === "ipUser" ? `${routeKey}|${ip}|${userKey}`
      : `${routeKey}|${ip}`;

    const result = this.limiter.tryAcquire(bucketKey, spec);
    res.setHeader?.("X-RateLimit-Limit", String(spec.limit));
    res.setHeader?.("X-RateLimit-Remaining", String(result.remaining));
    if (!result.allowed) {
      res.setHeader?.("Retry-After", String(Math.ceil(result.retryAfterMs / 1000)));
      throw new HttpException(
        { code: "rate_limited", detail: "Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi thử lại." },
        429,
      );
    }
    return true;
  }
}
