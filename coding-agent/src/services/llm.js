"use strict";
/* ===== Client gọi model cho coding agent (không streaming ở các vòng công cụ) =====
   Uỷ thác cho lớp providers (đa nhà cung cấp theo models.dev, gồm đường
   Anthropic Messages gốc) và giữ nguyên hợp đồng trả về {ok,status,json,text}
   với message đã chuẩn hoá về dạng OpenAI.
   Chuẩn hoá cả hai dạng tool-calling của model:
   - Structured: message.tool_calls theo chuẩn OpenAI.
   - Dạng văn bản của một số model (MiniMax): khối <tool_call>/<invoke> trong content. */
import * as providersSvc from "./providers.js";

export const NVIDIA_BASE = providersSvc.NVIDIA_BASE;

/* Giới hạn tần suất dùng chung cho mọi agent trong tiến trình: khi một lời
   gọi bị 429/503, tất cả lời gọi khác chờ chung một mốc thời gian thay vì
   cùng dội lại nhà cung cấp. Các agent chạy song song nhờ đó xếp hàng. */
const cooldowns = new Map();
const retryDelaysMs = [5000, 15000, 30000, 45000];

function cooldownKey(descriptor, model) {
  return `${descriptor?.providerId || descriptor?.baseUrl || "nvidia"}|${model || ""}`;
}

function waitMs(ms, signal) {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      const err = new Error("aborted");
      err.name = "AbortError";
      reject(err);
    };
    const timer = setTimeout(() => {
      if (signal) signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    if (signal) signal.addEventListener("abort", onAbort, { once: true });
  });
}

export async function callChatNonStream({ apiKey, provider, model, messages, tools, toolChoice, maxTokens = 4096, temperature = 0.3, reasoningEffort, timeoutMs = 120000, signal }) {
  const descriptor = provider || { providerId: "nvidia", kind: "openai", baseUrl: NVIDIA_BASE, apiKey: apiKey || "" };
  const extraBody = { top_p: 0.95 };
  if (reasoningEffort) extraBody.reasoning_effort = reasoningEffort;
  for (let attempt = 0; ; attempt++) {
    const key = cooldownKey(descriptor, model);
    await waitMs((cooldowns.get(key) || 0) - Date.now(), signal);
    const res = await providersSvc.callChatCompletion({
      provider: descriptor, model, messages, tools, toolChoice, maxTokens, temperature, signal, timeoutMs, extraBody,
    });
    const retryable = res.status === 429 || res.status === 503;
    if (!retryable || attempt >= retryDelaysMs.length || signal?.aborted) return res;
    cooldowns.set(key, Math.max(cooldowns.get(key) || 0, Date.now() + retryDelaysMs[attempt]));
  }
}

import { parseTextToolCalls, extractToolCalls, stripToolMarkup, parseToolArgs } from "./text-toolcalls.js";
export { parseTextToolCalls, extractToolCalls, stripToolMarkup, parseToolArgs };
