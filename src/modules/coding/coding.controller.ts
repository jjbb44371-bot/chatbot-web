import {
  All, Controller, Delete, Get, Param, Patch, Post, Req, Res, UseGuards,
} from "@nestjs/common";
import { CodingService } from "./coding.service";
import { AuthGuard } from "../../common/auth.guard";
import { Throttle } from "../../common/rate-limit.guard";

/* Trang Code + API tổng quan của coding agent — prefix api/coding.
   Mọi tuyến đều qua AuthGuard; trần tốc độ chung theo người dùng,
   các tuyến tốn kém gọi model/lệnh hẹp hơn ở từng phương thức. */
@Controller("api/coding")
@UseGuards(AuthGuard)
@Throttle({ limit: 120, windowMs: 60_000, keyBy: "user" })
export class CodingController {
  constructor(private readonly codingService: CodingService) {}

  @Get("me")
  me(@Req() req: any, @Res() res: any) { return this.codingService.me(req, res); }

  @Get("models")
  models(@Req() req: any, @Res() res: any) { return this.codingService.models(req, res); }

  @Get("memory")
  memory(@Req() req: any, @Res() res: any) { return this.codingService.memory(req, res); }

  @Get("search")
  search(@Req() req: any, @Res() res: any) { return this.codingService.search(req, res); }

  @Post("chat/stream")
  chatStream(@Req() req: any, @Res() res: any) { return this.codingService.chatStream(req, res); }

  @Post("btw")
  @Throttle({ limit: 10, windowMs: 60_000, keyBy: "user" })
  btw(@Req() req: any, @Res() res: any) { return this.codingService.btw(req, res); }

  @Get("mcp/status")
  mcpStatus(@Req() req: any, @Res() res: any) { return this.codingService.mcpStatus(req, res); }

  @Post("mcp/oauth/:name/start")
  @Throttle({ limit: 5, windowMs: 60_000, keyBy: "user" })
  mcpOAuthStart(@Req() req: any, @Res() res: any, @Param("name") name: string) {
    return this.codingService.mcpOAuthStart(req, res, name);
  }

  // --- Phiên làm việc ---
  @Get("sessions")
  listSessions(@Req() req: any, @Res() res: any) { return this.codingService.listSessions(req, res); }

  @Get("sessions/:id")
  getSession(@Req() req: any, @Res() res: any, @Param("id") id: string) {
    return this.codingService.sessionById(req, res, id);
  }

  @Patch("sessions/:id")
  renameSession(@Req() req: any, @Res() res: any, @Param("id") id: string) {
    return this.codingService.sessionById(req, res, id);
  }

  @Delete("sessions/:id")
  deleteSession(@Req() req: any, @Res() res: any, @Param("id") id: string) {
    return this.codingService.sessionById(req, res, id);
  }

  @Post("sessions/:id/clear")
  clear(@Req() req: any, @Res() res: any, @Param("id") id: string) {
    return this.codingService.clear(req, res, id);
  }

  @Post("sessions/:id/compact")
  @Throttle({ limit: 5, windowMs: 60_000, keyBy: "user" })
  compact(@Req() req: any, @Res() res: any, @Param("id") id: string) {
    return this.codingService.compact(req, res, id);
  }

  @Post("sessions/:id/fork")
  fork(@Req() req: any, @Res() res: any, @Param("id") id: string) {
    return this.codingService.fork(req, res, id);
  }

  @Post("sessions/:id/undo")
  undo(@Req() req: any, @Res() res: any, @Param("id") id: string) {
    return this.codingService.undoRedo(req, res, id, "undo");
  }

  @Post("sessions/:id/redo")
  redo(@Req() req: any, @Res() res: any, @Param("id") id: string) {
    return this.codingService.undoRedo(req, res, id, "redo");
  }

  @Post("sessions/:id/goal")
  goal(@Req() req: any, @Res() res: any, @Param("id") id: string) {
    return this.codingService.goal(req, res, id);
  }

  @Get("sessions/:id/team")
  teamStatus(@Req() req: any, @Res() res: any, @Param("id") id: string) {
    return this.codingService.teamStatus(req, res, id);
  }

  @Get("plugins")
  pluginsList(@Req() req: any, @Res() res: any) { return this.codingService.pluginsList(req, res); }

  @Post("plugins/install")
  @Throttle({ limit: 10, windowMs: 60_000, keyBy: "user" })
  pluginInstall(@Req() req: any, @Res() res: any) { return this.codingService.pluginInstall(req, res); }

  @Delete("plugins/:name")
  @Throttle({ limit: 10, windowMs: 60_000, keyBy: "user" })
  pluginDelete(@Req() req: any, @Res() res: any, @Param("name") name: string) {
    return this.codingService.pluginDelete(req, res, name);
  }

  @Post("plugins/:name/toggle")
  @Throttle({ limit: 30, windowMs: 60_000, keyBy: "user" })
  pluginToggle(@Req() req: any, @Res() res: any, @Param("name") name: string) {
    return this.codingService.pluginToggle(req, res, name);
  }

  // --- Lịch hẹn & lệnh nền ---
  @Get("schedules")
  listSchedules(@Req() req: any, @Res() res: any) { return this.codingService.listSchedules(req, res); }

  @Post("schedules")
  createSchedule(@Req() req: any, @Res() res: any) { return this.codingService.createSchedule(req, res); }

  @Post("schedules/:id/:action")
  scheduleAction(
    @Req() req: any, @Res() res: any,
    @Param("id") id: string, @Param("action") action: string,
  ) { return this.codingService.scheduleAction(req, res, id, action); }

  @Get("jobs/:id")
  getJob(@Req() req: any, @Res() res: any, @Param("id") id: string) {
    return this.codingService.job(req, res, id);
  }

  @Post("jobs/:id/kill")
  killJob(@Req() req: any, @Res() res: any, @Param("id") id: string) {
    return this.codingService.job(req, res, id, "/kill");
  }

  // --- Workspace & tương tác ---
  @Post("approvals/:id")
  approval(@Req() req: any, @Res() res: any, @Param("id") id: string) {
    return this.codingService.approval(req, res, id);
  }

  @Post("questions/:id")
  question(@Req() req: any, @Res() res: any, @Param("id") id: string) {
    return this.codingService.question(req, res, id);
  }

  @Get("files")
  files(@Req() req: any, @Res() res: any) { return this.codingService.files(req, res); }

  @Get("commands")
  commands(@Req() req: any, @Res() res: any) { return this.codingService.commands(req, res); }

  @Get("read-file")
  readFile(@Req() req: any, @Res() res: any) { return this.codingService.readFile(req, res); }

  @Post("commands/shell")
  @Throttle({ limit: 30, windowMs: 60_000, keyBy: "user" })
  shellCommand(@Req() req: any, @Res() res: any) { return this.codingService.shellCommand(req, res); }

  // --- Bảng Trình duyệt: xem trực tiếp + bàn giao quyền điều khiển ---
  @Get("browser/pages")
  browserPages(@Req() req: any, @Res() res: any) { return this.codingService.browserPages(req, res); }

  @Get("browser/screenshot")
  @Throttle({ limit: 300, windowMs: 60_000, keyBy: "user" })
  browserScreenshot(@Req() req: any, @Res() res: any) { return this.codingService.browserScreenshot(req, res); }

  @Post("browser/control")
  browserControl(@Req() req: any, @Res() res: any) { return this.codingService.browserControl(req, res); }

  @Post("browser/input")
  @Throttle({ limit: 120, windowMs: 60_000, keyBy: "user" })
  browserInput(@Req() req: any, @Res() res: any) { return this.codingService.browserInput(req, res); }
}

/* Proxy xem trước Bolt-style: như trước đây, tuyến này không qua guard
   (trang xem trước trong iframe cùng origin tự nó không mang token). */
@Controller("api/coding/preview")
export class CodingPreviewController {
  constructor(private readonly codingService: CodingService) {}

  @All(":port{/*rest}")
  preview(
    @Req() req: any, @Res() res: any,
    @Param("port") port: string, @Param("rest") rest?: string,
  ) {
    return this.codingService.preview(req, res, port, rest);
  }
}
