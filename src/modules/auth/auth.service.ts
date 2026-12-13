import { Injectable } from "@nestjs/common";
import { LegacyCoreService } from "../../common/legacy-core.service";

@Injectable()
export class AuthService {
  constructor(private readonly legacy: LegacyCoreService) {}

  register(req: any, res: any) {
    return this.legacy.call("src/handlers/auth.js", "handleRegister", req, res);
  }

  login(req: any, res: any) {
    return this.legacy.call("src/handlers/auth.js", "handleLogin", req, res);
  }

  logout(req: any, res: any) {
    return this.legacy.call("src/handlers/auth.js", "handleLogout", req, res);
  }

  me(req: any, res: any) {
    return this.legacy.call("src/handlers/auth.js", "handleMe", req, res);
  }
}
