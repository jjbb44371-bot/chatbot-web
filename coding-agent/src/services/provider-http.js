"use strict";
import { callAnthropicNonStream } from "./provider-anthropic.js";
import { nextApiKey, withTimeoutSignal } from "./provider-catalog.js";
/* ---------- Gọi chat không stream (chuẩn hoá về dạng OpenAI) ---------- */
export async function callChatCompletion({ provider, model, messages, tools, toolChoice, maxTokens = 4096, temperature = 0.3, signal, timeoutMs = 120000, extraBody = null }) {
  if (provider.kind === "anthropic") {
    return callAnthropicNonStream(provider, { model, messages, tools, toolChoice, maxTokens, temperature, signal, timeoutMs });
  }
  const payload = { model, messages, temperature, max_tokens: maxTokens, stream: false };
  if (tools?.length) { payload.tools = tools; payload.tool_choice = toolChoice || "auto"; }
  if (extraBody && typeof extraBody === "object") Object.assign(payload, extraBody);
  const res = await fetch(`${provider.baseUrl}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${nextApiKey(provider)}` },
    body: JSON.stringify(payload),
    signal: withTimeoutSignal(signal, timeoutMs),
  });
  const text = await res.text().catch(() => "");
  let json = null;
  try { json = JSON.parse(text); } catch {}
  return { ok: res.ok, status: res.status, json, text };
}

/* Gọi chat ngắn không công cụ (ping kiểm tra model, tóm tắt, hỏi nhanh).
   Trả về chữ đã trích; lỗi ném kèm .status để nơi gọi phân loại 429/khác. */
export async function callSimpleChat(provider, model, messages, { maxTokens = 1000, temperature = 0.3, timeoutMs = 60000 } = {}) {
  const r = await callChatCompletion({ provider, model, messages, maxTokens, temperature, timeoutMs });
  if (!r.ok) {
    const err = new Error(`HTTP ${r.status}`);
    err.status = r.status;
    throw err;
  }
  const m = r.json?.choices?.[0]?.message || {};
  return String(m.content || "") + String(m.reasoning_content || m.reasoning || "");
}
