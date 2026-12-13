import { All, Controller, Get, Req, Res } from "@nestjs/common";
import { LegacyCoreService } from "../../common/legacy-core.service";

/* Phục vụ file tĩnh từ public/ và trả 404 JSON cho mọi đường còn lại —
   thay đường rơi xuống cuối cùng của bộ định tuyến cũ. */
@Controller()
export class StaticController {
  constructor(private readonly legacy: LegacyCoreService) {}

  @Get()
  root(@Req() req: any, @Res() res: any) {
    return this.serve(req, res, "/");
  }

  @All("/*splat")
  fallback(@Req() req: any, @Res() res: any) {
    const pathname = new URL(req.originalUrl || req.url, "http://localhost").pathname;
    return this.serve(req, res, pathname);
  }

  private async serve(req: any, res: any, pathname: string) {
    if (req.originalUrl) req.url = req.originalUrl;
    if ((req.method !== "GET" && req.method !== "HEAD") || pathname.startsWith("/api/")) {
      res.status(404).json({ detail: "Not found" });
      return;
    }
    const mod = await this.legacy.load("src/handlers/static-files.js");
    return mod.serveStatic(req, res, pathname);
  }
}
