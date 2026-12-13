import { Injectable } from "@nestjs/common";
import { LegacyCoreService } from "../../common/legacy-core.service";

const CODING = "src/handlers/coding.js";

@Injectable()
export class CodingService {
  constructor(private readonly legacy: LegacyCoreService) {}

  // --- Tổng quan / hội thoại ---
  me(req: any, res: any) { return this.legacy.call(CODING, "handleCodingMe", req, res); }
  models(req: any, res: any) { return this.legacy.call(CODING, "handleCodingModels", req, res); }
  memory(req: any, res: any) { return this.legacy.call(CODING, "handleCodingMemory", req, res); }
  search(req: any, res: any) { return this.legacy.call(CODING, "handleCodingSearch", req, res); }
  chatStream(req: any, res: any) { return this.legacy.call(CODING, "handleCodingChat", req, res); }
  btw(req: any, res: any) { return this.legacy.call(CODING, "handleCodingBtw", req, res); }
  mcpStatus(req: any, res: any) { return this.legacy.call(CODING, "handleCodingMcpStatus", req, res); }
  mcpOAuthStart(req: any, res: any, name: string) { return this.legacy.call(CODING, "handleMcpOAuthStart", req, res, name); }
  preview(req: any, res: any, port: string, rest?: string) {
    return this.legacy.call(CODING, "handleCodingPreview", req, res, port, rest);
  }

  // --- Phiên làm việc ---
  listSessions(req: any, res: any) { return this.legacy.call(CODING, "handleListCodingSessions", req, res); }
  sessionById(req: any, res: any, id: string) { return this.legacy.call(CODING, "handleCodingSessionById", req, res, id); }
  clear(req: any, res: any, id: string) { return this.legacy.call(CODING, "handleCodingClear", req, res, id); }
  compact(req: any, res: any, id: string) { return this.legacy.call(CODING, "handleCodingCompact", req, res, id); }
  fork(req: any, res: any, id: string) { return this.legacy.call(CODING, "handleCodingFork", req, res, id); }
  undoRedo(req: any, res: any, id: string, action: string) {
    return this.legacy.call(CODING, "handleCodingUndoRedo", req, res, id, action);
  }
  goal(req: any, res: any, id: string) { return this.legacy.call(CODING, "handleCodingGoal", req, res, id); }

  // --- Lịch hẹn & lệnh nền ---
  listSchedules(req: any, res: any) { return this.legacy.call(CODING, "handleListSchedules", req, res); }
  createSchedule(req: any, res: any) { return this.legacy.call(CODING, "handleCreateSchedule", req, res); }
  scheduleAction(req: any, res: any, id: string, action: string) {
    return this.legacy.call(CODING, "handleScheduleAction", req, res, id, action);
  }
  job(req: any, res: any, id: string, kill?: string) {
    return this.legacy.call(CODING, "handleCodingJob", req, res, id, kill);
  }

  // --- Workspace & tương tác ---
  approval(req: any, res: any, id: string) { return this.legacy.call(CODING, "handleCodingApproval", req, res, id); }
  question(req: any, res: any, id: string) { return this.legacy.call(CODING, "handleCodingQuestion", req, res, id); }
  files(req: any, res: any) { return this.legacy.call(CODING, "handleCodingFiles", req, res); }
  commands(req: any, res: any) { return this.legacy.call(CODING, "handleCodingCommands", req, res); }
  readFile(req: any, res: any) { return this.legacy.call(CODING, "handleCodingReadFile", req, res); }
  shellCommand(req: any, res: any) { return this.legacy.call(CODING, "handleCodingShellCommand", req, res); }

  // --- Bảng Trình duyệt của người dùng ---
  browserPages(req: any, res: any) { return this.legacy.call(CODING, "handleBrowserPages", req, res); }
  browserScreenshot(req: any, res: any) { return this.legacy.call(CODING, "handleBrowserScreenshot", req, res); }
  browserControl(req: any, res: any) { return this.legacy.call(CODING, "handleBrowserControl", req, res); }
  browserInput(req: any, res: any) { return this.legacy.call(CODING, "handleBrowserInput", req, res); }
  teamStatus(req: any, res: any, id: string) { return this.legacy.call(CODING, "handleCodingTeamStatus", req, res, id); }
  pluginsList(req: any, res: any) { return this.legacy.call(CODING, "handleCodingPluginsList", req, res); }
  pluginInstall(req: any, res: any) { return this.legacy.call(CODING, "handleCodingPluginInstall", req, res); }
  pluginDelete(req: any, res: any, name: string) { return this.legacy.call(CODING, "handleCodingPluginDelete", req, res, name); }
  pluginToggle(req: any, res: any, name: string) { return this.legacy.call(CODING, "handleCodingPluginToggle", req, res, name); }
}
