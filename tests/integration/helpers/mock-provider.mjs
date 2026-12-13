// Mock OpenAI-compatible provider cho test tích hợp.
// Nghe trên 127.0.0.1 cổng ngẫu nhiên (port 0). Mỗi POST /v1/chat/completions
// (trừ lượt "ping" kiểm tra model) tiêu thụ một kịch bản trong hàng đợi:
//
//   { content: "Xin chào" }                                  -> assistant text
//   { toolCalls: [{ name, arguments(đối tượng|chuỗi), id? }] } -> assistant tool_calls
//   { status: 200, json: { choices: [...] } }                -> nguyên văn json
//   { status: 500, body: "..." | { error: ... } }            -> lỗi HTTP
//
// Nếu body.stream === true: phát SSE theo từng chunk delta rồi [DONE].
// Lượt probe model của máy chủ ("ping", 1 tin nhắn user duy nhất) được trả
// "pong" mà KHÔNG tiêu thụ kịch bản — nhờ vậy kịch bản trong test giữ nguyên
// thứ tự dù máy chủ có probe nền. Mọi request đều được ghi vào `requests`.
import http from "node:http";

function normalizeToolCalls(list) {
  return (list || []).map((tc, i) => ({
    id: tc.id || `call_mock_${i + 1}`,
    type: "function",
    function: {
      name: tc.function?.name || tc.name || "",
      arguments:
        typeof (tc.function?.arguments ?? tc.arguments) === "string"
          ? (tc.function?.arguments ?? tc.arguments)
          : JSON.stringify(tc.function?.arguments ?? tc.arguments ?? {}),
    },
  }));
}

function scriptMessage(item) {
  const fromJson = item?.json?.choices?.[0]?.message;
  const content =
    item?.content ?? item?.streamText ?? fromJson?.content ?? "";
  const rawCalls = item?.toolCalls ?? item?.tool_calls ?? fromJson?.tool_calls;
  const tool_calls = rawCalls?.length ? normalizeToolCalls(rawCalls) : undefined;
  return { content: String(content ?? ""), tool_calls };
}

export function textItem(content) {
  return { content: String(content) };
}

export function toolItem(name, args, id) {
  return { content: "", toolCalls: [{ name, arguments: args, ...(id ? { id } : {}) }] };
}

export async function createMockProvider(script = []) {
  const queue = [...script];
  const requests = [];

  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const urlPath = new URL(req.url, "http://127.0.0.1").pathname;
      const raw = Buffer.concat(chunks).toString("utf8");
      let body = {};
      try { body = raw ? JSON.parse(raw) : {}; } catch {}

      const sendJson = (status, obj) => {
        const buf = Buffer.from(JSON.stringify(obj), "utf8");
        res.writeHead(status, { "Content-Type": "application/json", "Content-Length": buf.length });
        res.end(buf);
      };

      if (req.method === "GET" && (urlPath.endsWith("/models") || urlPath === "/v1/models")) {
        requests.push({ at: Date.now(), method: req.method, path: urlPath, body, kind: "models" });
        return sendJson(200, {
          object: "list",
          data: [
            { id: "mock/model-a", object: "model" },
            { id: "mock/model-b", object: "model" },
          ],
        });
      }

      if (req.method === "POST" && urlPath.endsWith("/chat/completions")) {
        const messages = Array.isArray(body.messages) ? body.messages : [];
        const isProbePing =
          messages.length === 1 &&
          typeof messages[0].content === "string" &&
          messages[0].content.trim() === "ping";
        requests.push({
          at: Date.now(), method: req.method, path: urlPath, body,
          stream: body.stream === true, kind: isProbePing ? "probe-ping" : "chat",
          headers: { authorization: req.headers.authorization || "" },
        });

        if (isProbePing) {
          return sendJson(200, {
            id: "chatcmpl-mock-ping", object: "chat.completion", model: body.model || "mock",
            choices: [{ index: 0, message: { role: "assistant", content: "pong" }, finish_reason: "stop" }],
          });
        }

        let item = queue.shift();
        // Kịch bản động: hàm nhận body request để suy ra tham số (ví dụ
        // pageId mà browser_open vừa trả trong tool result trước đó).
        if (typeof item === "function") item = item(body);
        if (!item) {
          const text = "(mock: không có kịch bản cho lượt gọi này)";
          if (body.stream === true) {
            res.writeHead(200, { "Content-Type": "text/event-stream; charset=utf-8" });
            res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\n`);
            res.write("data: [DONE]\n\n");
            return res.end();
          }
          return sendJson(200, {
            id: "chatcmpl-mock-empty", object: "chat.completion", model: body.model || "mock",
            choices: [{ index: 0, message: { role: "assistant", content: text }, finish_reason: "stop" }],
          });
        }

        if (item.status && item.status !== 200) {
          const payload = item.body ?? item.json ?? { error: { message: "mock error" } };
          if (typeof payload === "string") {
            res.writeHead(item.status, { "Content-Type": "text/plain; charset=utf-8" });
            return res.end(payload);
          }
          return sendJson(item.status, payload);
        }

        const { content, tool_calls } = scriptMessage(item);

        if (body.stream === true) {
          res.writeHead(200, { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache" });
          const base = { id: "chatcmpl-mock", object: "chat.completion.chunk", created: 0, model: body.model || "mock" };
          if (tool_calls?.length) {
            const delta = {
              tool_calls: tool_calls.map((tc, i) => ({
                index: i, id: tc.id, type: "function",
                function: { name: tc.function.name, arguments: tc.function.arguments },
              })),
            };
            res.write(`data: ${JSON.stringify({ ...base, choices: [{ index: 0, delta, finish_reason: null }] })}\n\n`);
          } else {
            for (const chunk of content.match(/[\s\S]{1,4}/g) || []) {
              res.write(`data: ${JSON.stringify({ ...base, choices: [{ index: 0, delta: { content: chunk }, finish_reason: null }] })}\n\n`);
            }
          }
          res.write("data: [DONE]\n\n");
          return res.end();
        }

        if (item.json) return sendJson(200, item.json);
        return sendJson(200, {
          id: "chatcmpl-mock", object: "chat.completion", model: body.model || "mock",
          choices: [{
            index: 0,
            message: { role: "assistant", content, ...(tool_calls ? { tool_calls } : {}) },
            finish_reason: tool_calls ? "tool_calls" : "stop",
          }],
        });
      }

      requests.push({ at: Date.now(), method: req.method, path: urlPath, body, kind: "other" });
      return sendJson(404, { error: { message: `mock: đường dẫn không hỗ trợ ${req.method} ${urlPath}` } });
    });
  });

  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const port = server.address().port;
  const url = `http://127.0.0.1:${port}`;
  let closed = false;

  return {
    url,
    port,
    requests,
    server,
    push(...items) { queue.push(...items); },
    get remaining() { return queue.length; },
    async close() {
      if (closed) return;
      closed = true;
      try { server.closeAllConnections?.(); } catch {}
      await new Promise((resolve) => server.close(() => resolve()));
    },
  };
}
