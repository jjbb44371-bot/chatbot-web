import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from "@nestjs/common";
import { LegacyCoreService } from "./legacy-core.service";

/* Guard xác thực dùng chung của lõi cũ: token Bearer trong bảng
   auth_tokens. Gắn user vào req.user cho các lớp phía sau nếu cần. */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly legacy: LegacyCoreService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    const user = await this.legacy.getAuthUser(req);
    if (!user) {
      throw new UnauthorizedException({
        code: "auth_required",
        detail: "Chưa đăng nhập",
      });
    }
    req.user = user;
    return true;
  }
}
