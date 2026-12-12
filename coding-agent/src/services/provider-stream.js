"use strict";
import { buildAnthropicBody } from "./provider-anthropic.js";
import { nextApiKey, withTimeoutSignal } from "./provider-catalog.js";
/* ---------- Streaming: phát các delta đã chuẩn hoá qua onDelta ---------- */
export async function streamOpenAiCompatible(provider, params, onDelta) {
  const payload = { ...params.payload, stream: true };
  const res = await fetch(`${provider.baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream",
      Authorization: `Bearer ${nextApiKey(provider)}`,
    },
    body: JSON.stringify(payload),
    signal: withTimeoutSignal(params.signal, params.timeoutMs),
  });
  if (!res.ok) return { ok: false, status: res.status, text: await res.text().catch(() => "") };
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    const lines = buf.split("\n");
    buf = lines.pop();
    for (const line of lines) {
      const t = line.trim();
      if (!t.startsWith("data:") || t.slice(5).trim() === "[DONE]") continue;
      try {
        const delta = JSON.parse(t.slice(5)).choices?.[0]?.delta || {};
        const out = {};
        if (delta.content) out.content = delta.content;
        const reasoning = delta.reasoning_content || delta.reasoning || "";
        if (reasoning) out.reasoning = reasoning;
        if (out.content || out.reasoning) onDelta(out);
      } catch {}
    }
  }
  return { ok: true, status: res.status };
}

export async function streamAnthropic(provider, params, onDelta) {
  const body = buildAnthropicBody({ ...params, stream: true });
  const res = await fetch(`${provider.baseUrl}/v1/messages`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": nextApiKey(provider),
      "anthropic-version": "2023-06-01",
      Accept: "text/event-stream",
    },
    body: JSON.stringify(body),
    signal: withTimeoutSignal(params.signal, params.timeoutMs),
  });
  if (!res.ok) return { ok: false, status: res.status, text: await res.text().catch(() => "") };
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    const lines = buf.split("\n");
    buf = lines.pop();
    for (const line of lines) {
      const t = line.trim();
      if (!t.startsWith("data:")) continue;
      try {
        const ev = JSON.parse(t.slice(5));
        const d = ev.delta || {};
        if (d.type === "text_delta" && d.text) onDelta({ content: d.text });
        else if (d.type === "thinking_delta" && d.thinking) onDelta({ reasoning: d.thinking });
      } catch {}
    }
  }
  return { ok: true, status: res.status };
}

/* params: {model, messages, temperature, maxTokens (hoặc max_tokens), extraBody, signal, timeoutMs}
   onDelta({content?, reasoning?}) được gọi cho từng mẩu nhận được. */
export async function streamChatCompletion(provider, params, onDelta) {
  const payload = {
    model: params.model,
    messages: params.messages,
    temperature: params.temperature ?? 0.3,
    max_tokens: params.maxTokens ?? params.max_tokens ?? 4096,
    ...(params.extraBody && typeof params.extraBody === "object" ? params.extraBody : {}),
  };
  if (provider.kind === "anthropic") {
    return streamAnthropic(provider, { ...params, payload }, onDelta);
  }
  return streamOpenAiCompatible(provider, { ...params, payload }, onDelta);
}
