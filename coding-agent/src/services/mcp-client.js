"use strict";
/* ===== Client MCP (Model Context Protocol) bằng SDK chính thức của Anthropic (v2) =====
   Máy chủ khai trong coding-agent/mcp.json, hỗ trợ hai transport:
   - stdio (mặc định): {name, command, args, env}
   - http (Streamable HTTP): {name, transport:"http", url, headers}
     Giá trị header viết dạng "env:TEN_BIEN" sẽ được lấy từ biến môi trường
     phía máy chủ để file cấu hình không chứa bí mật.
   Đàm phán phiên bản giao thức mặc định là "auto" (thử bản 2026-07-28 trước,
   lùi về 2025 khi máy chủ không hỗ trợ); từng máy chủ có thể khai
   "versionNegotiation":"pin:2026-07-28" để ép cứng khi kiểm soát cả hai phía.
   OAuth (authProvider) cố ý chưa triển khai đợt này — chỉ dành cấu trúc
   {issuer, clientId:"env:...", clientSecret:"env:...", scopes} trong tài liệu.
   Kết nối được mở lười và tái sử dụng trong tiến trình; công cụ MCP xuất hiện với tên
   <server>_<tool> và qua cổng quyền của agent ở vòng lặp (server đánh dấu
   trusted thì chạy luôn, các server khác hỏi duyệt ở chế độ ask/auto). */
import fs from "node:fs";
import { fileURLToPath } from "node:url";
const __dirname = path.dirname(fileURLToPath(import.meta.url));
import path from "node:path";
/* SDK được nạp LƯỜI ở lần kết nối MCP đầu tiên (biến cache bên dưới): nạp lạnh
   SDK v2 trên đĩa FUSE mất hàng chục giây, và import tĩnh ở đầu file sẽ bắt
   node --watch trả giá này trong mỗi lần khởi động lại khi sửa code. */
let sdkPromise = null;
function loadSdk() {
  if (!sdkPromise) {
    sdkPromise = (async () => {
      const clientMod = await import("@modelcontextprotocol/client");
      const stdioMod = await import("@modelcontextprotocol/client/stdio");
      return {
        Client: clientMod.Client,
        StreamableHTTPClientTransport: clientMod.StreamableHTTPClientTransport,
        StdioClientTransport: stdioMod.StdioClientTransport,
      };
    })().catch((e) => { sdkPromise = null; throw e; });
  }
  return sdkPromise;
}

export const CONFIG_PATH = path.join(__dirname, "..", "..", "mcp.json");
const CONNECT_TIMEOUT_MS = 60000;
const connections = new Map(); // name -> {cfg, client, status, error, tools:[{name,description,inputSchema}]}
let cachedConfig = null;
let cachedConfigMtime = 0;

export function loadConfig() {
  let mtime = 0;
  try { mtime = fs.statSync(CONFIG_PATH).mtimeMs; } catch { return { servers: [] }; }
  if (cachedConfig && mtime === cachedConfigMtime) return cachedConfig;
  try {
    const raw = JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8"));
    const servers = Array.isArray(raw.servers) ? raw.servers.filter((s) => s && s.name && (s.command || s.url)) : [];
    cachedConfig = { servers };
  } catch {
    cachedConfig = { servers: [] };
  }
  cachedConfigMtime = mtime;
  return cachedConfig;
}

function sanitizeToolName(serverName, toolName) {
  return `${serverName}_${toolName}`.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 80);
}

function transportOf(cfg) {
  if (cfg?.transport === "http") return "http";
  if (cfg?.transport === "stdio") return "stdio";
  return cfg?.url ? "http" : "stdio";
}

/* Đàm phán phiên bản: mặc định "auto" (thử bản mới, lùi về 2025 khi cần).
   Khai trong cấu hình: "versionNegotiation":"auto" | "pin:2026-07-28" |
   {"pin":"2026-07-28"} để ép cứng một bản giao thức cho máy chủ đó. */
function negotiationOf(cfg) {
  // Probe chờ tối đa 10s: đủ cho máy chủ thật trả lời discover, nhưng không
  // bắt máy chủ đời cũ (không trả lời discover) chờ mặc định 60s của SDK rồi
  // mới lùi về initialize 2025. Trên stdio, hết probe chờ thì SDK tự lùi legacy.
  const probe = { timeoutMs: 10000 };
  const raw = cfg?.versionNegotiation;
  if (raw && typeof raw === "object") {
    if (typeof raw.pin === "string" && raw.pin.trim()) return { mode: { pin: raw.pin.trim() }, probe };
    if (raw.mode === "auto") return { mode: "auto", probe };
    if (raw.mode === "legacy") return { mode: "legacy" };
    if (raw.mode && typeof raw.mode === "object" && typeof raw.mode.pin === "string") return { mode: { pin: raw.mode.pin }, probe };
    return { mode: "auto", probe };
  }
  if (typeof raw === "string") {
    const s = raw.trim();
    if (s.startsWith("pin:")) return { mode: { pin: s.slice(4) }, probe };
    if (s === "legacy") return { mode: "legacy" };
    return { mode: "auto", probe };
  }
  return { mode: "auto", probe };
}

/* Header cố định cho transport HTTP: giá trị dạng "env:TEN_BIEN" được thay bằng
   biến môi trường phía máy chủ để file cấu hình không chứa bí mật. */
function resolveHeaders(headersCfg) {
  const headers = {};
  if (headersCfg && typeof headersCfg === "object") {
    for (const [k, v] of Object.entries(headersCfg)) {
      if (typeof v !== "string") continue;
      const value = v.startsWith("env:") ? String(process.env[v.slice(4)] || "") : v;
      if (value) headers[k] = value;
    }
  }
  return headers;
}

async function ensureConnected(cfg) {
  const existing = connections.get(cfg.name);
  if (existing && existing.status === "connected") return existing;
  if (existing && existing.connecting) {
    try { await existing.connecting; } catch {}
    return connections.get(cfg.name);
  }
  const entry = { cfg, client: null, status: "connecting", error: "", era: null, tools: [], connecting: null };
  connections.set(cfg.name, entry);
  entry.connecting = (async () => {
    const { Client, StreamableHTTPClientTransport, StdioClientTransport } = await loadSdk();
    const client = new Client(
      { name: "chatbot-coding-agent", version: "1.0.0" },
      { capabilities: {}, versionNegotiation: negotiationOf(cfg) },
    );
    let transport;
    if (transportOf(cfg) === "http") {
      let url;
      try { url = new URL(String(cfg.url || "")); } catch { throw new Error(`URL MCP không hợp lệ: ${cfg.name}`); }
      if (!["http:", "https:"].includes(url.protocol)) throw new Error(`Transport HTTP chỉ hỗ trợ http/https: ${cfg.name}`);
      const headers = resolveHeaders(cfg.headers);
      transport = new StreamableHTTPClientTransport(url, {
        requestInit: Object.keys(headers).length ? { headers } : undefined,
        // Đã xác minh trong .d.ts của bản 2.5.0: redirectPolicy nhận
        // "same-origin" | "follow", mặc định same-origin. Đặt tường minh để
        // header tuỳ chỉnh không bao giờ bị chuyển sang origin khác.
        redirectPolicy: "same-origin",
        reconnectionOptions: {
          maxReconnectionDelay: 15000,
          initialReconnectionDelay: 1000,
          reconnectionDelayGrowFactor: 1.5,
          maxRetries: 2,
        },
      });
    } else {
      const env = { PATH: process.env.PATH || "" };
      if (cfg.env && typeof cfg.env === "object") {
        for (const [k, v] of Object.entries(cfg.env)) if (typeof v === "string") env[k] = v;
      }
      transport = new StdioClientTransport({
        command: String(cfg.command),
        args: Array.isArray(cfg.args) ? cfg.args.map(String) : [],
        env,
        stderr: "ignore",
      });
    }
    await Promise.race([
      client.connect(transport),
      new Promise((_, reject) => setTimeout(() => reject(new Error("Kết nối MCP quá thời gian")), CONNECT_TIMEOUT_MS)),
    ]);
    const listed = await client.listTools().catch(() => ({ tools: [] }));
    entry.client = client;
    entry.tools = (listed.tools || []).map((t) => ({
      name: String(t.name),
      description: String(t.description || ""),
      inputSchema: t.inputSchema && typeof t.inputSchema === "object" ? t.inputSchema : { type: "object", properties: {} },
    }));
    entry.status = "connected";
    entry.error = "";
    try { entry.era = typeof client.getProtocolEra === "function" ? (client.getProtocolEra() || null) : null; }
    catch { entry.era = null; }
    return entry;
  })();
  try {
    await entry.connecting;
  } catch (e) {
    entry.status = "error";
    entry.error = String(e?.message || e).slice(0, 300);
    entry.client = null;
    entry.era = null;
    entry.tools = [];
  } finally {
    entry.connecting = null;
  }
  return entry;
}

export async function getConnectedEntries() {
  const { servers } = loadConfig();
  const entries = [];
  for (const cfg of servers) {
    if (cfg.enabled === false) continue;
    const entry = await ensureConnected(cfg).catch(() => connections.get(cfg.name));
    if (entry && entry.status === "connected") entries.push(entry);
  }
  return entries;
}

export async function getToolDefinitions() {
  const entries = await getConnectedEntries();
  const defs = [];
  for (const entry of entries) {
    for (const tool of entry.tools) {
      defs.push({
        type: "function",
        function: {
          name: sanitizeToolName(entry.cfg.name, tool.name),
          description: `[MCP ${entry.cfg.name}] ${tool.description || tool.name}`,
          parameters: tool.inputSchema,
        },
      });
    }
  }
  return defs;
}

export function findToolEntry(toolName) {
  for (const entry of connections.values()) {
    if (entry.status !== "connected") continue;
    for (const tool of entry.tools) {
      if (sanitizeToolName(entry.cfg.name, tool.name) === toolName) return { entry, tool };
    }
  }
  return null;
}

export function isMcpTool(toolName) {
  return !!findToolEntry(toolName);
}

export function permissionFor(toolName, mode) {
  const found = findToolEntry(toolName);
  if (!found) return null;
  if (found.entry.cfg.trusted === true) return { effect: "allow", resource: toolName };
  if (mode === "accept") return { effect: "allow", resource: toolName };
  return { effect: "ask", reason: `Công cụ MCP từ máy chủ "${found.entry.cfg.name}" — cần bạn duyệt`, resource: toolName };
}

function formatMcpResult(result) {
  if (!result || typeof result !== "object") return String(result ?? "");
  const parts = [];
  if (Array.isArray(result.content)) {
    for (const c of result.content) {
      if (c.type === "text" && typeof c.text === "string") parts.push(c.text);
      else if (c.type === "resource" && c.resource?.text) parts.push(String(c.resource.text));
      else if (c.type === "image") parts.push("[Máy chủ MCP trả về một ảnh — chưa hiển thị trực tiếp được.]");
      else parts.push(`[${c.type || "dữ liệu"} từ MCP]`);
    }
  }
  if (result.structuredContent) parts.push(JSON.stringify(result.structuredContent));
  if (result.isError) parts.unshift("(Máy chủ MCP báo lỗi)");
  return (parts.join("\n") || JSON.stringify(result)).slice(0, 12000);
}

export async function callMcpTool(toolName, args) {
  const found = findToolEntry(toolName);
  if (!found) throw new Error(`Không tìm thấy công cụ MCP: ${toolName}`);
  try {
    const result = await found.entry.client.callTool({ name: found.tool.name, arguments: args && typeof args === "object" ? args : {} });
    return formatMcpResult(result);
  } catch (e) {
    // Ở v2 một số lỗi từ máy chủ là lỗi giao thức khiến callTool ném ngoại lệ
    // thay vì trả kết quả isError — chuẩn hoá thành cùng một dạng văn bản lỗi.
    return `(Máy chủ MCP báo lỗi): ${String(e?.message || e).slice(0, 500)}`;
  }
}

export async function getStatusDetailed() {
  const { servers } = loadConfig();
  const out = [];
  for (const cfg of servers) {
    if (cfg.enabled === false) {
      out.push({ name: cfg.name, transport: transportOf(cfg), era: null, trusted: cfg.trusted === true, status: "disabled", error: "", tools: [] });
      continue;
    }
    const entry = await ensureConnected(cfg);
    out.push({
      name: cfg.name,
      transport: transportOf(cfg),
      era: entry.era || null,
      trusted: cfg.trusted === true,
      status: entry.status,
      error: entry.error || "",
      tools: entry.tools.map((t) => t.name),
    });
  }
  return out;
}

/* ===== Kỹ năng MCP qua extension io.modelcontextprotocol/skills (SEP-2640) =====
   Nạp lười lớp SkillsClient ở lần dùng đầu tiên. Kỹ năng được quảng cáo dưới
   dạng <server>:<skill>; nội dung đọc về đã được SDK kiểm chứng kích thước và
   digest so với mục liệt kê của máy chủ trước khi đưa vào ngữ cảnh. */

export { listMcpSkills, readMcpSkill } from "./mcp-skills.js";
