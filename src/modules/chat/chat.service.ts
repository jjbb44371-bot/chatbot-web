import { Injectable } from "@nestjs/common";
import { LegacyCoreService } from "../../common/legacy-core.service";
import { ServiceResult } from "../auth/auth.service";

const STREAM = "src/handlers/chat-stream.js";

function isoNow(): string {
  return new Date().toISOString().replace(/\.\d+Z$/, "Z");
}

function hasServerKey(): boolean {
  return Boolean((process.env.NVIDIA_API_KEY || "").trim());
}

@Injectable()
export class ChatService {
  constructor(private readonly legacy: LegacyCoreService) {}

  private async dbMod(): Promise<any> { return this.legacy.load("src/db.js"); }
  private async modelsMod(): Promise<any> { return this.legacy.load("src/models-service.js"); }
  private async guardrailsMod(): Promise<any> { return this.legacy.load("src/security/guardrails.js"); }

  async health(): Promise<ServiceResult> {
    return {
      status: 200,
      body: {
        ok: true,
        service: "chatbot-fullstack-node",
        runtime: "node " + process.version,
        database: "sqlite (node:sqlite)",
        hasServerKey: hasServerKey(),
        time: isoNow(),
      },
    };
  }

  async getSettings(user: any): Promise<ServiceResult> {
    const db = await this.dbMod();
    const s = db.getSettings(user.id);
    return {
      status: 200,
      body: {
        model: s.model,
        style: s.style,
        deepThink: s.deep_think === "1",
        webSearch: s.web_search !== "0",
        customInstruction: s.custom_instruction || "",
        hasServerKey: hasServerKey(),
      },
    };
  }

  async putSettings(req: any, user: any): Promise<ServiceResult> {
    const db = await this.dbMod();
    const models = await this.modelsMod();
    const guardrails = await this.guardrailsMod();
    const b = await this.legacy.readJson(req);
    const customInstruction = b.customInstruction ?? b.custom_instruction;
    if (customInstruction !== undefined && !guardrails.screenCustomInstruction(customInstruction))
      return { status: 422, body: { code: "unsafe_custom_instruction", detail: "Hướng dẫn tùy chỉnh chứa nội dung không phù hợp" } };
    if (b.model !== undefined && b.model !== null) {
      if (!(await models.modelAllowed(String(b.model))))
        return { status: 400, body: { code: "model_not_allowed", detail: "Model không nằm trong danh sách được hỗ trợ" } };
    }
    db.saveSettings({
      model: b.model,
      style: b.style,
      custom_instruction: customInstruction,
      deep_think: b.deepThink,
      web_search: b.webSearch,
    }, user.id);
    const s = db.getSettings(user.id);
    return {
      status: 200,
      body: {
        model: s.model,
        style: s.style,
        deepThink: s.deep_think === "1",
        webSearch: s.web_search !== "0",
        customInstruction: s.custom_instruction || "",
      },
    };
  }

  /* Danh sách model và thăm dò chạy thẳng hàm của models-service (vẫn
     ghi vào res thô như trước). */
  async listModels(req: any, res: any): Promise<any> {
    return this.legacy.call("src/models-service.js", "handleModels", req, res);
  }

  async probeModels(req: any, res: any): Promise<any> {
    return this.legacy.call("src/models-service.js", "handleProbeModels", req, res);
  }

  async createSession(req: any, user: any): Promise<ServiceResult> {
    const db = await this.dbMod();
    const b = await this.legacy.readJson(req);
    return { status: 201, body: db.createSession(b.title, user.id) };
  }

  async listSessions(user: any): Promise<ServiceResult> {
    const db = await this.dbMod();
    return { status: 200, body: { sessions: db.listSessions(user.id) } };
  }

  async sessionById(req: any, user: any, id: string): Promise<ServiceResult> {
    const db = await this.dbMod();
    if (req.method === "DELETE") {
      if (!db.deleteSession(id, user.id))
        return { status: 404, body: { detail: "Không tìm thấy đoạn chat" } };
      return { status: 200, body: { ok: true } };
    }
    const data = db.getSession(id, user.id);
    if (!data) return { status: 404, body: { detail: "Không tìm thấy đoạn chat" } };
    return { status: 200, body: data };
  }

  stream(req: any, res: any) {
    return this.legacy.call(STREAM, "handleChatStream", req, res);
  }
}
