"use strict";
import { nextApiKey, withTimeoutSignal } from "./provider-catalog.js";
/* ---------- Anthropic: chuyển đổi hai chiều ---------- */
export function anthropicContentBlocks(content) {
  if (typeof content === "string") return content ? [{ type: "text", text: content }] : [{ type: "text", text: "" }];
  if (!Array.isArray(content)) return [{ type: "text", text: String(content ?? "") }];
  const blocks = [];
  for (const part of content) {
    if (part?.type === "text") blocks.push({ type: "text", text: part.text || "" });
    else if (part?.type === "image_url") {
      const url = part.image_url?.url || "";
      const m = url.match(/^data:([^;]+);base64,([\s\S]+)$/);
      if (m) blocks.push({ type: "image", source: { type: "base64", media_type: m[1], data: m[2] } });
      else if (/^https?:\/\//i.test(url)) blocks.push({ type: "image", source: { type: "url", url } });
    }
  }
  return blocks.length ? blocks : [{ type: "text", text: "" }];
}

export function buildAnthropicBody({ model, messages, tools, toolChoice, maxTokens, temperature, stream = false }) {
  const systemParts = [];
  const out = [];
  const push = (role, blocks) => {
    const last = out[out.length - 1];
    if (role === "user" && last?.role === "user" && Array.isArray(last.content)) last.content.push(...blocks);
    else out.push({ role, content: blocks });
  };
  for (const msg of messages || []) {
    if (msg.role === "system") {
      if (typeof msg.content === "string" && msg.content.trim()) systemParts.push(msg.content);
      continue;
    }
    if (msg.role === "tool") {
      push("user", [{
        type: "tool_result",
        tool_use_id: msg.tool_call_id || "",
        content: typeof msg.content === "string" ? msg.content : JSON.stringify(msg.content ?? ""),
      }]);
      continue;
    }
    if (msg.role === "assistant" && Array.isArray(msg.tool_calls) && msg.tool_calls.length) {
      const blocks = [];
      if (typeof msg.content === "string" && msg.content.trim()) blocks.push({ type: "text", text: msg.content });
      for (const tc of msg.tool_calls) {
        let input = {};
        try { input = JSON.parse(tc.function?.arguments || "{}"); } catch {}
        blocks.push({ type: "tool_use", id: tc.id, name: tc.function?.name || "", input });
      }
      out.push({ role: "assistant", content: blocks });
      continue;
    }
    push(msg.role === "assistant" ? "assistant" : "user", anthropicContentBlocks(msg.content));
  }
  const body = {
    model,
    max_tokens: Math.max(1, Math.floor(Number(maxTokens) || 4096)),
    temperature: temperature ?? 0.3,
    messages: out,
    stream: !!stream,
  };
  if (systemParts.length) body.system = systemParts.join("\n\n");
  if (tools?.length) {
    body.tools = tools.map((t) => ({
      name: t.function?.name || "",
      description: t.function?.description || "",
      input_schema: t.function?.parameters && typeof t.function.parameters === "object"
        ? t.function.parameters : { type: "object", properties: {} },
    }));
    body.tool_choice = { type: toolChoice === "none" ? "none" : "auto" };
  }
  return body;
}

export function normalizeAnthropicResponse(json) {
  const blocks = Array.isArray(json?.content) ? json.content : [];
  let content = "", reasoning = "";
  const toolCalls = [];
  for (const b of blocks) {
    if (b.type === "text") content += b.text || "";
    else if (b.type === "thinking") reasoning += b.thinking || "";
    else if (b.type === "tool_use") {
      toolCalls.push({
        id: b.id,
        type: "function",
        function: { name: b.name || "", arguments: JSON.stringify(b.input ?? {}) },
      });
    }
  }
  return { content, reasoning_content: reasoning, ...(toolCalls.length ? { tool_calls: toolCalls } : {}) };
}

export async function callAnthropicNonStream(provider, params) {
  const body = buildAnthropicBody({ ...params, stream: false });
  const res = await fetch(`${provider.baseUrl}/v1/messages`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": nextApiKey(provider),
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify(body),
    signal: withTimeoutSignal(params.signal, params.timeoutMs || 120000),
  });
  const text = await res.text().catch(() => "");
  let json = null;
  try { json = JSON.parse(text); } catch {}
  if (!res.ok) return { ok: false, status: res.status, json, text };
  return {
    ok: true,
    status: res.status,
    json: { choices: [{ message: normalizeAnthropicResponse(json) }] },
    text,
  };
}
