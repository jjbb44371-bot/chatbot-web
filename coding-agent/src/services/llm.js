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

export async function callChatNonStream({ apiKey, provider, model, messages, tools, toolChoice, maxTokens = 4096, temperature = 0.3, reasoningEffort, timeoutMs = 120000, signal }) {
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

import { parseTextToolCalls, extractToolCalls, stripToolMarkup, parseToolArgs } from "./text-toolcalls.js";
export { parseTextToolCalls, extractToolCalls, stripToolMarkup, parseToolArgs };
