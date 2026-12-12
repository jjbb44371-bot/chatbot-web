#!/usr/bin/env node
// Máy chủ MCP echo tối thiểu tự viết bằng JSON-RPC 2.0 qua stdio —
// KHÔNG cần cài SDK. Đủ để coding agent của dự án chính kết nối thử:
// khai báo trong coding-agent/mcp.json, ví dụ:
//   { "name": "echo", "command": "node",
//     "args": ["examples/mcp-echo/server.mjs"] }
// Giao thức: mỗi thông điệp là một dòng JSON trên stdout.
// Thông điệp không phải JSON-RPC (ví dụ log khởi động) TUYỆT ĐỐI không
// được ghi vào stdout khi chạy kiểu MCP — mọi log ghi ra stderr.
import readline from "node:readline";

const PROTOCOL_VERSION = "2024-11-05";
const TOOLS = [
  {
    name: "echo",
    description: "Lặp lại đúng văn bản được truyền vào, kèm tiền tố echo:.",
    inputSchema: {
      type: "object",
      properties: { text: { type: "string", description: "Văn bản cần lặp lại" } },
      required: ["text"],
    },
  },
  {
    name: "reverse",
    description: "Đảo ngược chuỗi văn bản được truyền vào.",
    inputSchema: {
      type: "object",
      properties: { text: { type: "string", description: "Văn bản cần đảo ngược" } },
      required: ["text"],
    },
  },
];

function send(obj) {
  process.stdout.write(JSON.stringify(obj) + "\n");
}
function result(id, value) {
  send({ jsonrpc: "2.0", id, result: value });
}
function error(id, code, message) {
  send({ jsonrpc: "2.0", id, error: { code, message } });
}

function handle(msg) {
  const { id, method, params } = msg || {};
  const isNotification = id === undefined || id === null;
  try {
    if (method === "initialize") {
      return result(id, {
        protocolVersion: params?.protocolVersion || PROTOCOL_VERSION,
        capabilities: { tools: {} },
        serverInfo: { name: "mcp-echo-example", version: "1.0.0" },
      });
    }
    if (method === "ping") return isNotification ? null : result(id, {});
    if (method === "notifications/initialized") return null;
    if (method === "tools/list") return result(id, { tools: TOOLS });
    if (method === "tools/call") {
      const name = params?.name;
      const text = String(params?.arguments?.text ?? "");
      if (name === "echo") {
        return result(id, { content: [{ type: "text", text: `echo: ${text}` }] });
      }
      if (name === "reverse") {
        return result(id, { content: [{ type: "text", text: [...text].reverse().join("") }] });
      }
      return error(id, -32601, `Không có công cụ tên '${name}'`);
    }
    if (isNotification) return null;
    return error(id, -32601, `Phương thức chưa hỗ trợ: ${method}`);
  } catch (e) {
    if (!isNotification) error(id, -32603, String(e?.message || e));
  }
}

const rl = readline.createInterface({ input: process.stdin, terminal: false });
rl.on("line", (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let msg;
  try { msg = JSON.parse(trimmed); } catch { return; }
  handle(msg);
});
