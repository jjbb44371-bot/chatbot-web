import { Controller, Delete, Get, Param, Post, Req, Res, UseGuards } from "@nestjs/common";
import { AuthService, ServiceResult } from "./auth.service";
import { AuthGuard } from "../../common/auth.guard";
import { Throttle } from "../../common/rate-limit.guard";

function send(res: any, result: ServiceResult): void {
  res.status(result.status).json(result.body);
}

@Controller("api/auth")
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post("register")
  @Throttle({ limit: 10, windowMs: 60_000, keyBy: "ip" })
  async register(@Req() req: any, @Res() res: any) {
    send(res, await this.authService.register(req));
  }

  @Post("login")
  @Throttle({ limit: 30, windowMs: 60_000, keyBy: "ip" })
  async login(@Req() req: any, @Res() res: any) {
    send(res, await this.authService.login(req));
  }

  @Post("logout")
  async logout(@Req() req: any, @Res() res: any) {
    send(res, await this.authService.logout(req));
  }

  @Get("me")
  @UseGuards(AuthGuard)
  me(@Req() req: any, @Res() res: any) {
    send(res, this.authService.me(req.user));
  }

  /* Quản lý vòng đời token (phiên đăng nhập của chính tài khoản). */
  @Get("tokens")
  @UseGuards(AuthGuard)
  async listTokens(@Req() req: any, @Res() res: any) {
    send(res, await this.authService.listTokens(req, req.user));
  }

  @Delete("tokens/:id")
  @UseGuards(AuthGuard)
  async revokeToken(@Req() req: any, @Res() res: any, @Param("id") id: string) {
    send(res, await this.authService.revokeToken(req.user, id));
  }

  @Post("logout-all")
  @UseGuards(AuthGuard)
  async logoutAll(@Req() req: any, @Res() res: any) {
    send(res, await this.authService.logoutAll(req, req.user));
  }

  @Post("change-password")
  @UseGuards(AuthGuard)
  @Throttle({ limit: 5, windowMs: 60_000, keyBy: "user" })
  async changePassword(@Req() req: any, @Res() res: any) {
    send(res, await this.authService.changePassword(req, req.user));
  }
}
