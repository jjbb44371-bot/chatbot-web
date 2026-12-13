import { Injectable } from "@nestjs/common";
import { LegacyCoreService } from "../../common/legacy-core.service";

const API = "src/handlers/chat-api.js";
const STREAM = "src/handlers/chat-stream.js";

@Injectable()
export class ChatService {
  constructor(private readonly legacy: LegacyCoreService) {}

  health(req: any, res: any) {
    return this.legacy.call(API, "handleHealth", req, res);
  }

  getSettings(req: any, res: any) {
    return this.legacy.call(API, "handleGetSettings", req, res);
  }

  putSettings(req: any, res: any) {
    return this.legacy.call(API, "handlePutSettings", req, res);
  }

  listModels(req: any, res: any) {
    return this.legacy.call(API, "handleListModels", req, res);
  }

  probeModels(req: any, res: any) {
    return this.legacy.call(API, "handleProbeModelsRoute", req, res);
  }

  createSession(req: any, res: any) {
    return this.legacy.call(API, "handleCreateChatSession", req, res);
  }

  listSessions(req: any, res: any) {
    return this.legacy.call(API, "handleListChatSessions", req, res);
  }

  sessionById(req: any, res: any, id: string) {
    return this.legacy.call(API, "handleChatSessionById", req, res, id);
  }

  stream(req: any, res: any) {
    return this.legacy.call(STREAM, "handleChatStream", req, res);
  }
}
