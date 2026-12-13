import { Controller, Delete, Get, Param, Post, Put, Req, Res, UseGuards } from "@nestjs/common";
import { ChatService } from "./chat.service";
import { AuthGuard } from "../../common/auth.guard";

@Controller("api")
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  @Get("health")
  health(@Req() req: any, @Res() res: any) {
    return this.chatService.health(req, res);
  }

  @Get("settings")
  @UseGuards(AuthGuard)
  getSettings(@Req() req: any, @Res() res: any) {
    return this.chatService.getSettings(req, res);
  }

  @Put("settings")
  @UseGuards(AuthGuard)
  putSettings(@Req() req: any, @Res() res: any) {
    return this.chatService.putSettings(req, res);
  }

  @Get("models")
  listModels(@Req() req: any, @Res() res: any) {
    return this.chatService.listModels(req, res);
  }

  @Post("models/probe")
  probeModels(@Req() req: any, @Res() res: any) {
    return this.chatService.probeModels(req, res);
  }

  @Post("sessions")
  @UseGuards(AuthGuard)
  createSession(@Req() req: any, @Res() res: any) {
    return this.chatService.createSession(req, res);
  }

  @Get("sessions")
  @UseGuards(AuthGuard)
  listSessions(@Req() req: any, @Res() res: any) {
    return this.chatService.listSessions(req, res);
  }

  @Get("sessions/:id")
  @UseGuards(AuthGuard)
  getSession(@Req() req: any, @Res() res: any, @Param("id") id: string) {
    return this.chatService.sessionById(req, res, id);
  }

  @Delete("sessions/:id")
  @UseGuards(AuthGuard)
  deleteSession(@Req() req: any, @Res() res: any, @Param("id") id: string) {
    return this.chatService.sessionById(req, res, id);
  }

  @Post("chat/stream")
  stream(@Req() req: any, @Res() res: any) {
    return this.chatService.stream(req, res);
  }
}
