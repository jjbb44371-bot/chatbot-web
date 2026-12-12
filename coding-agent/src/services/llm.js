"use strict";
/* ===== Client gọi model cho coding agent (không streaming ở các vòng công cụ) =====
   Uỷ thác cho lớp providers (đa nhà cung cấp theo models.dev, gồm đường
   Anthropic Messages gốc) và giữ nguyên hợp đồng trả về {ok,status,json,text}
   với message đã chuẩn hoá về dạng OpenAI.
   Chuẩn hoá cả hai dạng tool-calling của model:
   - Structured: message.tool_calls theo chuẩn OpenAI.
   - Dạng văn bản của một số model (MiniMax): khối <tool_call>/<invoke> trong content. */
import * as providersSvc from "./providers.js";

const NVIDIA_BASE = providersSvc.NVIDIA_BASE;

async function callChatNonStream({ apiKey, provider, model, messages, tools, toolChoice, maxTokens = 4096, temperature = 0.3, reasoningEffort, timeoutMs = 120000, signal }) {
  const descriptor = provider || { providerId: "nvidia", kind: "openai", baseUrl: NVIDIA_BASE, apiKey: apiKey || "" };
  const extraBody = { top_p: 0.95 };
  if (reasoningEffort) extraBody.reasoning_effort = reasoningEffort;
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await providersSvc.callChatCompletion({
      provider: descriptor, model, messages, tools, toolChoice, maxTokens, temperature, signal, timeoutMs, extraBody,
    });
    if (res.status === 429 && attempt === 0 && !signal?.aborted) {
      await new Promise((r) => setTimeout(r, 8000)); // bị giới hạn tần suất tạm thời: chờ rồi thử lại một lần
      continue;
    }
    return res;
  }
}

function parseTextToolCalls(content) {
  const calls = [];
  const re = /<invoke name="([^"]+)">([\s\S]*?)<\/invoke>/g;
  let m;
  while ((m = re.exec(String(content || "")))) {
    const inner = m[2];
    const args = {};
    const getParam = (tag) => ((inner.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`)) || [])[1] || "").trim();
    for (const tag of ["query", "url", "path", "oldText", "newText", "content", "pattern", "command", "workdir", "format", "include", "question", "patch", "code", "jobId", "input"]) {
      const v = getParam(tag);
      if (v) args[tag] = v;
    }
    for (const tag of ["offset", "limit", "timeout", "startLine", "endLine"]) {
      const v = getParam(tag);
      if (v && /^\d+$/.test(v)) args[tag] = Number(v);
    }
    for (const tag of ["replaceAll", "literal", "caseSensitive", "hidden", "background", "force", "pty"]) {
      const v = getParam(tag);
      if (v) args[tag] = v === "true";
    }
    const optionsRaw = getParam("options");
    if (optionsRaw) { try { const parsed = JSON.parse(optionsRaw); if (Array.isArray(parsed)) args.options = parsed.map(String).slice(0, 8); } catch {} }
    const argsRaw = getParam("args");
    if (argsRaw) { try { args.args = JSON.parse(argsRaw); } catch {} }
    calls.push({
      id: `call_${crypto.randomUUID()}`,
      type: "function",
      function: { name: m[1], arguments: JSON.stringify(args) },
    });
  }
  return calls;
}

function extractToolCalls(msg) {
  if (msg?.tool_calls?.length) return msg.tool_calls;
  if (msg?.content) {
    const parsed = parseTextToolCalls(msg.content);
    if (parsed.length) return parsed;
  }
  return [];
}

function stripToolMarkup(content) {
  let t = String(content || "");
  if (!/<tool_call>|<invoke|]minimax\[>/.test(t)) return t;
  return t
    .replace(/<tool_call>[\s\S]*?<\/tool_call>/g, "")
    .replace(/<invoke[\s\S]*?<\/invoke>/g, "")
    .replace(/<tool_call>|<\/tool_call>|<invoke[^>]*>|<\/invoke>|<query>|<\/query>|<url>|<\/url>|<path>|<\/path>|<oldText>|<\/oldText>|<newText>|<\/newText>|<content>|<\/content>|<pattern>|<\/pattern>|<command>|<\/command>|<args>|<\/args>|<offset>|<\/offset>|<limit>|<\/limit>|<timeout>|<\/timeout>|<workdir>|<\/workdir>|<format>|<\/format>|<include>|<\/include>|<replaceAll>|<\/replaceAll>|<literal>|<\/literal>|<caseSensitive>|<\/caseSensitive>|<hidden>|<\/hidden>|<question>|<\/question>|<options>|<\/options>|<patch>|<\/patch>|<code>|<\/code>|<jobId>|<\/jobId>|<input>|<\/input>|<pty>|<\/pty>/g, "")
    .split("]<]minimax[>[").join(" ")
    .split("]<]minimax[>").join(" ")
    .replace(/minimax\[>/g, "")
    .trim();
}

function parseToolArgs(tc) {
  const raw = tc?.function?.arguments;
  if (!raw) return {};
  if (typeof raw === "object") return raw;
  try { return JSON.parse(raw); } catch { return {}; }
}

export { NVIDIA_BASE, callChatNonStream, extractToolCalls, parseTextToolCalls, stripToolMarkup, parseToolArgs };
