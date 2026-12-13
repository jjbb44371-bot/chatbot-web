import { Controller, Get, Post, Req, Res, UseGuards } from "@nestjs/common";
import { AuthService } from "./auth.service";
import { AuthGuard } from "../../common/auth.guard";

@Controller("api/auth")
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post("register")
  register(@Req() req: any, @Res() res: any) {
    return this.authService.register(req, res);
  }

  @Post("login")
  login(@Req() req: any, @Res() res: any) {
    return this.authService.login(req, res);
  }

  @Post("logout")
  logout(@Req() req: any, @Res() res: any) {
    return this.authService.logout(req, res);
  }

  @Get("me")
  @UseGuards(AuthGuard)
  me(@Req() req: any, @Res() res: any) {
    return this.authService.me(req, res);
  }
}
