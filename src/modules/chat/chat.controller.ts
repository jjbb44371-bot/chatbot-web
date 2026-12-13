import { Controller, Delete, Get, Param, Post, Put, Req, Res, UseGuards } from "@nestjs/common";
import { ChatService } from "./chat.service";
import { ServiceResult } from "../auth/auth.service";
import { AuthGuard } from "../../common/auth.guard";
import { Throttle } from "../../common/rate-limit.guard";

function send(res: any, result: ServiceResult): void {
  res.status(result.status).json(result.body);
}

@Controller("api")
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  @Get("health")
  async health(@Req() req: any, @Res() res: any) {
    send(res, await this.chatService.health());
  }

  @Get("settings")
  @UseGuards(AuthGuard)
  async getSettings(@Req() req: any, @Res() res: any) {
    send(res, await this.chatService.getSettings(req.user));
  }

  @Put("settings")
  @UseGuards(AuthGuard)
  async putSettings(@Req() req: any, @Res() res: any) {
    send(res, await this.chatService.putSettings(req, req.user));
  }

  @Get("models")
  listModels(@Req() req: any, @Res() res: any) {
    return this.chatService.listModels(req, res);
  }

  /* Thăm dò model tốn nhiều lượt gọi tới nhà cung cấp: chặn tốc độ. */
  @Post("models/probe")
  @Throttle({ limit: 3, windowMs: 60_000, keyBy: "user" })
  probeModels(@Req() req: any, @Res() res: any) {
    return this.chatService.probeModels(req, res);
  }

  @Post("sessions")
  @UseGuards(AuthGuard)
  async createSession(@Req() req: any, @Res() res: any) {
    send(res, await this.chatService.createSession(req, req.user));
  }

  @Get("sessions")
  @UseGuards(AuthGuard)
  async listSessions(@Req() req: any, @Res() res: any) {
    send(res, await this.chatService.listSessions(req.user));
  }

  @Get("sessions/:id")
  @UseGuards(AuthGuard)
  async getSession(@Req() req: any, @Res() res: any, @Param("id") id: string) {
    send(res, await this.chatService.sessionById(req, req.user, id));
  }

  @Delete("sessions/:id")
  @UseGuards(AuthGuard)
  async deleteSession(@Req() req: any, @Res() res: any, @Param("id") id: string) {
    send(res, await this.chatService.sessionById(req, req.user, id));
  }

  @Post("chat/stream")
  @Throttle({ limit: 30, windowMs: 60_000, keyBy: "ipUser" })
  stream(@Req() req: any, @Res() res: any) {
    return this.chatService.stream(req, res);
  }
}
