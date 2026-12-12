"use strict";
/* Provider catalog: models.dev + hardcoded compat + API-key helpers (tách từ providers.js). */
export const CHAT_SKIP_RE = /embed|rerank|safety|guard|clip|detector|translate|pii|decider|nemoretriever|cosmos|ising|starcoder|arctic|gliner/i;

export const MODELS_DEV_URL = "https://models.dev/api.json";
const MODELS_DEV_TTL_MS = 3600 * 1000;
export const NVIDIA_BASE = "https://integrate.api.nvidia.com/v1";

export const HARDCODED_COMPAT = {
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

export function trimSlash(u) {
  return String(u || "").replace(/\/+$/, "");
}

let modelsDevCache = null; // {at, db}
export async function fetchModelsDev() {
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

export function classifyProvider(providerId, p) {
  if (!p || typeof p !== "object") return null;
  if (p.npm === "@ai-sdk/anthropic") return { kind: "anthropic", baseUrl: "https://api.anthropic.com" };
  const npm = String(p.npm || "");
  if ((npm === "@ai-sdk/openai-compatible" || npm.includes("openrouter")) && p.api)
    return { kind: "openai", baseUrl: trimSlash(p.api) };
  if (HARDCODED_COMPAT[providerId]) return { kind: "openai", baseUrl: HARDCODED_COMPAT[providerId] };
  return null;
}

export function providerModels(p) {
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

export function overrideBaseUrl(providerId) {
  const key = "PROVIDER_BASE_URL_" + providerId.toUpperCase().replace(/[^A-Z0-9]/g, "_");
  return trimSlash(process.env[key] || "");
}

/* Một biến môi trường có thể chứa nhiều key phân tách bằng dấu phẩy/chấm phẩy. */
export function parseApiKeys(raw) {
  return String(raw || "").split(/[,;]/).map((s) => s.trim()).filter(Boolean);
}

const apiKeyCounters = new Map();
export function providerApiKeys(provider) {
  if (!provider) return [];
  if (Array.isArray(provider.apiKeys) && provider.apiKeys.length) {
    const keys = provider.apiKeys.map((k) => String(k || "").trim()).filter(Boolean);
    if (keys.length) return keys;
  }
  return parseApiKeys(provider.apiKey || "");
}

export function nextApiKey(provider) {
  const keys = providerApiKeys(provider);
  if (!keys.length) return String(provider?.apiKey || "");
  if (keys.length === 1) return keys[0];
  const counterId = String(provider.providerId || provider.envVar || provider.baseUrl || "provider");
  const idx = apiKeyCounters.get(counterId) || 0;
  apiKeyCounters.set(counterId, idx + 1);
  return keys[idx % keys.length];
}

/* Các nhà cung cấp đã cấu hình khóa. models = null nghĩa là ứng viên lấy từ
   catalog riêng của nhà cung cấp đó (đường dự phòng NVIDIA khi models.dev
   không tải được). */
export async function getConfiguredProviders() {
  const db = await fetchModelsDev();
  const out = [];
  if (db) {
    for (const [providerId, p] of Object.entries(db)) {
      const cls = classifyProvider(providerId, p);
      if (!cls) continue;
      const envVar = (p.env || []).find((e) => String(process.env[e] || "").trim());
      if (!envVar) continue;
      const apiKeys = parseApiKeys(process.env[envVar]);
      out.push({
        providerId,
        name: p.name || providerId,
        kind: overrideBaseUrl(providerId) && cls.kind === "anthropic" ? cls.kind : cls.kind,
        baseUrl: overrideBaseUrl(providerId) || cls.baseUrl,
        apiKey: apiKeys[0] || String(process.env[envVar]).trim(),
        apiKeys,
        envVar,
        models: providerModels(p),
      });
    }
    if (out.length) return out;
  }
  const nvidiaKeys = parseApiKeys(process.env.NVIDIA_API_KEY);
  const key = nvidiaKeys[0] || String(process.env.NVIDIA_API_KEY || "").trim();
  if (key) {
    out.push({
      providerId: "nvidia",
      name: "NVIDIA",
      kind: "openai",
      baseUrl: overrideBaseUrl("nvidia") || NVIDIA_BASE,
      apiKey: key,
      apiKeys: nvidiaKeys,
      envVar: "NVIDIA_API_KEY",
      models: null,
    });
  }
  return out;
}

export function withTimeoutSignal(signal, timeoutMs) {
  if (!timeoutMs) return signal;
  const t = AbortSignal.timeout(timeoutMs);
  return signal ? AbortSignal.any([signal, t]) : t;
}
