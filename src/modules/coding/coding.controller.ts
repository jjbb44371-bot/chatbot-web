import {
  All, Controller, Delete, Get, Param, Patch, Post, Req, Res, UseGuards,
} from "@nestjs/common";
import { CodingService } from "./coding.service";
import { AuthGuard } from "../../common/auth.guard";

/* Trang Code + API tổng quan của coding agent — prefix api/coding. */
@Controller("api/coding")
@UseGuards(AuthGuard)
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
  btw(@Req() req: any, @Res() res: any) { return this.codingService.btw(req, res); }

  @Get("mcp/status")
  mcpStatus(@Req() req: any, @Res() res: any) { return this.codingService.mcpStatus(req, res); }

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
  shellCommand(@Req() req: any, @Res() res: any) { return this.codingService.shellCommand(req, res); }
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
