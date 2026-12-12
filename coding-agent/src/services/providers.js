"use strict";
/* ===== Lớp nhà cung cấp model đa nguồn (đọc từ models.dev) =====
   Danh mục nhà cung cấp/model lấy từ https://models.dev/api.json (cache bộ nhớ
   1 giờ). Chỉ những nhà cung cấp có API key trong biến môi trường máy chủ mới
   được liệt kê. Hai nhóm giao thức được hỗ trợ:
   - OpenAI-compatible: 289 nhà cung cấp trong models.dev khai endpoint qua
     trường `api`, cộng thêm các endpoint tương thích công khai của
     OpenAI/Groq/Google/Mistral/xAI... (bảng HARDCODED_COMPAT).
   - Anthropic: Messages API gốc (không dùng lớp tương thích OpenAI vốn chỉ
     dành cho thử nghiệm) với bộ chuyển đổi hai chiều thực thi tại đây.
   Mọi khóa chỉ đọc từ biến môi trường máy chủ; trình duyệt không bao giờ
   nhìn thấy khóa hay biết chi tiết nhà cung cấp nào đang được dùng. */
const CHAT_SKIP_RE = /embed|rerank|safety|guard|clip|detector|translate|pii|decider|nemoretriever|cosmos|ising|starcoder|arctic|gliner/i;

const MODELS_DEV_URL = "https://models.dev/api.json";
const MODELS_DEV_TTL_MS = 3600 * 1000;
const NVIDIA_BASE = "https://integrate.api.nvidia.com/v1";

const HARDCODED_COMPAT = {
  openai: "https://api.openai.com/v1",
  groq: "https://api.groq.com/openai/v1",
  google: "https://generativelanguage.googleapis.com/v1beta/openai",
  mistral: "https://api.mistral.ai/v1",
  xai: "https://api.x.ai/v1",
  togetherai: "https://api.together.xyz/v1",
  deepinfra: "https://api.deepinfra.com/v1/openai",
  cerebras: "https://api.cerebras.ai/v1",
  perplexity: "https://api.perplexity.ai",
};

function trimSlash(u) {
  return String(u || "").replace(/\/+$/, "");
}

let modelsDevCache = null; // {at, db}
async function fetchModelsDev() {
  if (modelsDevCache && Date.now() - modelsDevCache.at < MODELS_DEV_TTL_MS) return modelsDevCache.db;
  try {
    const res = await fetch(MODELS_DEV_URL, { signal: AbortSignal.timeout(20000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const db = await res.json();
    modelsDevCache = { at: Date.now(), db };
    return db;
  } catch {
    return modelsDevCache?.db || null;
  }
}

function classifyProvider(providerId, p) {
  if (!p || typeof p !== "object") return null;
  if (p.npm === "@ai-sdk/anthropic") return { kind: "anthropic", baseUrl: "https://api.anthropic.com" };
  const npm = String(p.npm || "");
  if ((npm === "@ai-sdk/openai-compatible" || npm.includes("openrouter")) && p.api)
    return { kind: "openai", baseUrl: trimSlash(p.api) };
  if (HARDCODED_COMPAT[providerId]) return { kind: "openai", baseUrl: HARDCODED_COMPAT[providerId] };
  return null;
}

function providerModels(p) {
  return Object.values(p?.models || {})
    .filter((m) => {
      if (!m?.id) return false;
      const out = m.modalities?.output || [];
      if (out.length && !out.includes("text")) return false;
      if (CHAT_SKIP_RE.test(m.id) || CHAT_SKIP_RE.test(m.name || "")) return false;
      return true;
    })
    .map((m) => ({
      id: m.id,
      label: m.name || m.id,
      vision: (m.modalities?.input || []).includes("image"),
      toolCall: m.tool_call === true,
      context: Number(m.limit?.context) || 0,
    }));
}

function overrideBaseUrl(providerId) {
  const key = "PROVIDER_BASE_URL_" + providerId.toUpperCase().replace(/[^A-Z0-9]/g, "_");
  return trimSlash(process.env[key] || "");
}

/* Các nhà cung cấp đã cấu hình khóa. models = null nghĩa là ứng viên lấy từ
   catalog riêng của nhà cung cấp đó (đường dự phòng NVIDIA khi models.dev
   không tải được). */
async function getConfiguredProviders() {
  const db = await fetchModelsDev();
  const out = [];
  if (db) {
    for (const [providerId, p] of Object.entries(db)) {
      const cls = classifyProvider(providerId, p);
      if (!cls) continue;
      const envVar = (p.env || []).find((e) => String(process.env[e] || "").trim());
      if (!envVar) continue;
      out.push({
        providerId,
        name: p.name || providerId,
        kind: overrideBaseUrl(providerId) && cls.kind === "anthropic" ? cls.kind : cls.kind,
        baseUrl: overrideBaseUrl(providerId) || cls.baseUrl,
        apiKey: String(process.env[envVar]).trim(),
        envVar,
        models: providerModels(p),
      });
    }
    if (out.length) return out;
  }
  const key = String(process.env.NVIDIA_API_KEY || "").trim();
  if (key) {
    out.push({
      providerId: "nvidia",
      name: "NVIDIA",
      kind: "openai",
      baseUrl: overrideBaseUrl("nvidia") || NVIDIA_BASE,
      apiKey: key,
      envVar: "NVIDIA_API_KEY",
      models: null,
    });
  }
  return out;
}

function encodeModelId(providerId, modelId) {
  return `${providerId}/${modelId}`;
}

/* Định dạng lưu lựa chọn là "<provider>/<model>"; id cũ dạng trần của NVIDIA
   (vd "minimaxai/minimax-m3.1-flash" đã lưu từ trước) vẫn được nhận khi
   nhà cung cấp nvidia đã cấu hình. */
async function resolveProvider(encodedId, providers = null) {
  const list = providers || (await getConfiguredProviders());
  const raw = String(encodedId || "");
  if (!raw || !list.length) return null;
  const slash = raw.indexOf("/");
  if (slash > 0) {
    const head = raw.slice(0, slash);
    const found = list.find((p) => p.providerId === head);
    if (found) return { provider: found, modelId: raw.slice(slash + 1), encodedId: raw };
  }
  const nvidia = list.find((p) => p.providerId === "nvidia");
  if (nvidia) return { provider: nvidia, modelId: raw, encodedId: encodeModelId("nvidia", raw) };
  return null;
}

/* Chọn tự động một model đã kiểm chứng phù hợp theo loại công việc.
   Ứng viên dựng từ `allowed` (Set/mảng id encoded "<provider>/<model>" hoặc
   id trần cũ của NVIDIA, id trần được phân giải về nhà cung cấp nvidia);
   meta vision/toolCall/context lấy từ provider.models theo modelId (không
   có meta thì coi như không vision, không toolCall, context 0).
   Lọc ưu tiên: needsVision chỉ giữ ứng viên vision nếu có ít nhất một ứng
   viên vision; needsTools tương tự với toolCall (áp sau lọc vision).
   Xếp hạng: model mặc định quen thuộc nvidia/minimaxai/minimax-m3.1-flash
   lên đầu, sau đó context lớn hơn thắng, cuối cùng giữ thứ tự ổn định
   theo `allowed`. Trả {provider, modelId, encodedId} hoặc null. */
function selectAutoModel({ providers, allowed, needsVision = false, needsTools = false } = {}) {
  const list = Array.isArray(providers) ? providers : [];
  if (!list.length || !allowed) return null;
  let ids;
  try { ids = [...allowed]; } catch { return null; }
  if (!ids.length) return null;
  const nvidia = list.find((p) => p?.providerId === "nvidia") || null;
  const candidates = [];
  ids.forEach((rawId, index) => {
    const raw = String(rawId || "");
    if (!raw) return;
    let provider = null;
    let modelId = raw;
    const slash = raw.indexOf("/");
    if (slash > 0) {
      const head = raw.slice(0, slash);
      const found = list.find((p) => p?.providerId === head);
      if (found) { provider = found; modelId = raw.slice(slash + 1); }
    }
    if (!provider && nvidia) { provider = nvidia; modelId = raw; }
    if (!provider) return;
    const meta = Array.isArray(provider.models) ? provider.models.find((m) => m?.id === modelId) : undefined;
    candidates.push({
      provider,
      modelId,
      encodedId: encodeModelId(provider.providerId, modelId),
      vision: !!meta?.vision,
      toolCall: !!meta?.toolCall,
      context: Number(meta?.context) || 0,
      index,
    });
  });
  if (!candidates.length) return null;
  let pool = candidates;
  if (needsVision) {
    const visionPool = pool.filter((c) => c.vision);
    if (visionPool.length) pool = visionPool;
  }
  if (needsTools) {
    const toolPool = pool.filter((c) => c.toolCall);
    if (toolPool.length) pool = toolPool;
  }
  const isPreferred = (c) => c.provider?.providerId === "nvidia" && c.modelId === "minimaxai/minimax-m3.1-flash";
  pool = [...pool].sort((a, b) => {
    const pa = isPreferred(a) ? 0 : 1;
    const pb = isPreferred(b) ? 0 : 1;
    if (pa !== pb) return pa - pb;
    if (b.context !== a.context) return b.context - a.context;
    return a.index - b.index;
  });
  const winner = pool[0];
  return { provider: winner.provider, modelId: winner.modelId, encodedId: winner.encodedId };
}

function withTimeoutSignal(signal, timeoutMs) {
  if (!timeoutMs) return signal;
  const t = AbortSignal.timeout(timeoutMs);
  return signal ? AbortSignal.any([signal, t]) : t;
}

/* ---------- Anthropic: chuyển đổi hai chiều ---------- */
function anthropicContentBlocks(content) {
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

function buildAnthropicBody({ model, messages, tools, toolChoice, maxTokens, temperature, stream = false }) {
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

function normalizeAnthropicResponse(json) {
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

async function callAnthropicNonStream(provider, params) {
  const body = buildAnthropicBody({ ...params, stream: false });
  const res = await fetch(`${provider.baseUrl}/v1/messages`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": provider.apiKey,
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

/* ---------- Gọi chat không stream (chuẩn hoá về dạng OpenAI) ---------- */
async function callChatCompletion({ provider, model, messages, tools, toolChoice, maxTokens = 4096, temperature = 0.3, signal, timeoutMs = 120000, extraBody = null }) {
  if (provider.kind === "anthropic") {
    return callAnthropicNonStream(provider, { model, messages, tools, toolChoice, maxTokens, temperature, signal, timeoutMs });
  }
  const payload = { model, messages, temperature, max_tokens: maxTokens, stream: false };
  if (tools?.length) { payload.tools = tools; payload.tool_choice = toolChoice || "auto"; }
  if (extraBody && typeof extraBody === "object") Object.assign(payload, extraBody);
  const res = await fetch(`${provider.baseUrl}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${provider.apiKey}` },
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
async function callSimpleChat(provider, model, messages, { maxTokens = 1000, temperature = 0.3, timeoutMs = 60000 } = {}) {
  const r = await callChatCompletion({ provider, model, messages, maxTokens, temperature, timeoutMs });
  if (!r.ok) {
    const err = new Error(`HTTP ${r.status}`);
    err.status = r.status;
    throw err;
  }
  const m = r.json?.choices?.[0]?.message || {};
  return String(m.content || "") + String(m.reasoning_content || m.reasoning || "");
}

/* ---------- Streaming: phát các delta đã chuẩn hoá qua onDelta ---------- */
async function streamOpenAiCompatible(provider, params, onDelta) {
  const payload = { ...params.payload, stream: true };
  const res = await fetch(`${provider.baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream",
      Authorization: `Bearer ${provider.apiKey}`,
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

async function streamAnthropic(provider, params, onDelta) {
  const body = buildAnthropicBody({ ...params, stream: true });
  const res = await fetch(`${provider.baseUrl}/v1/messages`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": provider.apiKey,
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
async function streamChatCompletion(provider, params, onDelta) {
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

export {
  MODELS_DEV_URL, NVIDIA_BASE, HARDCODED_COMPAT, CHAT_SKIP_RE,
  fetchModelsDev, classifyProvider, providerModels, getConfiguredProviders,
  encodeModelId, resolveProvider, selectAutoModel,
  buildAnthropicBody, normalizeAnthropicResponse,
  callChatCompletion, callSimpleChat, streamChatCompletion,
};
