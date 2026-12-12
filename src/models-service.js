import * as providersSvc from "../coding-agent/src/services/providers.js";
import { stmtGetSetting, stmtSetSetting } from "./db.js";
import { sendJson, nowIso } from "./http-util.js";
import { getAuthUser } from "./auth.js";
export const NVIDIA_BASE = "https://integrate.api.nvidia.com/v1";
/* ================= Kiểm tra model: chỉ giữ model gọi được & trả lời được =================
   Máy chủ thử gọi từng ứng viên trong catalog NVIDIA bằng một tin "ping" ngắn:
   - HTTP 2xx và có nội dung (hoặc reasoning) -> WORKING, đưa vào danh sách cho người dùng
   - 404/410/401/403/timeout/rỗng -> loại bỏ khỏi danh sách
   Kết quả được lưu cache trong DB (khóa model_health) 24h để không tốn quota
   mỗi lần mở trang; nút ↻ ở giao diện gọi POST /api/models/probe để kiểm tra lại. */
export const CHAT_SKIP_RE = /embed|rerank|safety|guard|clip|detector|translate|pii|decider|nemoretriever|cosmos|ising|starcoder|arctic|gliner/i;
export const MODEL_HEALTH_TTL_MS = 24 * 3600 * 1000;
let modelHealthCache = null;
let probingPromise = null;
export async function fetchCatalogIds() {
  const upstream = await fetch(`${NVIDIA_BASE}/models`);
  if (!upstream.ok) throw new Error(`HTTP ${upstream.status}`);
  const j = await upstream.json();
  return (j.data || []).map((m) => m.id).filter(Boolean);
}
export function getModelHealthCache() {
  if (modelHealthCache) return modelHealthCache;
  try {
    const row = stmtGetSetting.get("model_health");
    if (row) modelHealthCache = JSON.parse(row.value);
  } catch {}
  return modelHealthCache;
}
/* Danh sách model được phép dùng: chỉ các model ĐÃ KIỂM CHỨNG chạy được.
   Không có mục "model tự nhập" — tên model ngoài danh sách này bị từ chối
   ở cả API chat lẫn API settings, kể cả khi gọi API trực tiếp. */
export async function candidateModelsForProvider(provider) {
  if (provider.models) {
    let models = provider.models;
    if (provider.providerId === "nvidia") {
      // Gộp thêm danh mục thẳng của NVIDIA để không mất các model đang chạy
      // được mà models.dev chưa liệt kê.
      try {
        const legacyIds = (await fetchCatalogIds()).filter((id) => !CHAT_SKIP_RE.test(id));
        const seen = new Set(models.map((m) => m.id));
        models = [...models, ...legacyIds.filter((id) => !seen.has(id)).map((id) => ({ id, label: id, vision: false, toolCall: false }))];
      } catch {}
    }
    return models;
  }
  return (await fetchCatalogIds()).filter((id) => !CHAT_SKIP_RE.test(id)).map((id) => ({ id, label: id, vision: false, toolCall: false }));
}
export async function resolveAllowedModels() {
  const cached = getModelHealthCache();
  if (cached?.working?.length) return new Set(cached.working);
  try {
    const providers = await providersSvc.getConfiguredProviders();
    const set = new Set();
    for (const provider of providers) {
      const models = await candidateModelsForProvider(provider).catch(() => []);
      for (const m of models) set.add(providersSvc.encodeModelId(provider.providerId, m.id));
    }
    if (set.size) return set;
  } catch {}
  try { return new Set((await fetchCatalogIds()).filter((id) => !CHAT_SKIP_RE.test(id))); }
  catch { return new Set(); }
}
/* Kiểm tra một lựa chọn: khớp danh sách đã chứng nhận, hoặc là id trần cũ của
   NVIDIA tra được về nhà cung cấp nvidia, đều được chấp nhận. */
export async function modelAllowed(requested) {
  const rawAuto = String(requested || "").trim();
  if (rawAuto === "auto" || rawAuto === "") return true; // "auto"/rỗng: chọn tự động ở tầng phân giải bên dưới
  const allowed = await resolveAllowedModels();
  if (!allowed.size) return true;
  const raw = String(requested || "");
  if (allowed.has(raw)) return true;
  const resolved = await providersSvc.resolveProvider(raw).catch(() => null);
  return !!(resolved && (allowed.has(resolved.encodedId) || allowed.has(resolved.modelId)));
}
/* Phân giải model theo yêu cầu: id cụ thể hợp lệ thì như cũ; "auto"/rỗng thì
   tự chọn trong danh sách đã kiểm chứng theo nhu cầu (ảnh/công cụ), có thể
   trả null nếu không có ứng viên nào phân giải được. */
export async function resolveModelForRequest(requested, { needsVision = false, needsTools = false } = {}) {
  const raw = String(requested || "").trim();
  if (raw && raw !== "auto") return providersSvc.resolveProvider(requested).catch(() => null);
  const allowed = await resolveAllowedModels();
  const providers = await providersSvc.getConfiguredProviders();
  return providersSvc.selectAutoModel({ providers, allowed, needsVision, needsTools });
}
/* Kết quả probe: "working" (200 và có nội dung) | "broken" (404/410/401/403 hoặc 200 rỗng) |
   "unknown" (429/lỗi mạng/timeout sau khi thử lại) — unknown KHÔNG bị kết luận là chết. */
export async function probeOneModel(provider, modelId) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const r = await providersSvc.callChatCompletion({
        provider, model: modelId,
        messages: [{ role: "user", content: "ping" }],
        maxTokens: 128, temperature: 0, timeoutMs: 20000,
      });
      if (!r.ok) {
        if (r.status === 429 && attempt === 0) { // giới hạn tần suất tạm thời: chờ rồi thử lại, không kết luận chết
          await new Promise((r2) => setTimeout(r2, 5000));
          continue;
        }
        return "broken";
      }
      const m = r.json?.choices?.[0]?.message || {};
      const text = (m.content || "") + (m.reasoning_content || "") + (m.reasoning || "");
      return text.trim().length > 0 ? "working" : "broken";
    } catch {
      if (attempt === 0) { await new Promise((r) => setTimeout(r, 2000)); continue; }
      return "unknown";
    }
  }
  return "unknown";
}
export function probeModels() {
  if (probingPromise) return probingPromise;
  probingPromise = (async () => {
    const providers = await providersSvc.getConfiguredProviders();
    if (!providers.length) throw new Error("no_api_key");
    const candidates = [];
    for (const provider of providers) {
      const models = await candidateModelsForProvider(provider).catch(() => []);
      for (const m of models)
        candidates.push({ encodedId: providersSvc.encodeModelId(provider.providerId, m.id), provider, modelId: m.id });
    }
    const previouslyWorking = new Set(getModelHealthCache()?.working || []);
    const workingSet = new Set();
    let idx = 0;
    async function worker() {
      while (idx < candidates.length) {
        const c = candidates[idx++];
        const result = await probeOneModel(c.provider, c.modelId);
        const wasWorking = previouslyWorking.has(c.encodedId) || previouslyWorking.has(c.modelId);
        // "unknown" (429/timeout): giữ lại nếu trước đó từng chạy được, tránh loại oan cả ngày vì một lần probe xấu
        if (result === "working" || (result === "unknown" && wasWorking))
          workingSet.add(c.encodedId);
      }
    }
    await Promise.all(Array.from({ length: Math.min(2, candidates.length) }, worker)); // song song thấp để không tự gây bão 429
    const record = { probedAt: nowIso(), total: candidates.length, working: candidates.filter((c) => workingSet.has(c.encodedId)).map((c) => c.encodedId) };
    stmtSetSetting.run("model_health", JSON.stringify(record));
    modelHealthCache = record;
    return record;
  })().finally(() => { probingPromise = null; });
  return probingPromise;
}
export async function handleModels(req, res) {
  try {
    const cached = getModelHealthCache();
    const fresh = cached?.probedAt && (Date.now() - new Date(cached.probedAt).getTime() < MODEL_HEALTH_TTL_MS);
    if (!fresh) probeModels().catch(() => {}); // kiểm tra nền, không bắt người dùng chờ
    let ids;
    if (cached?.working?.length) ids = cached.working;
    else ids = [...(await resolveAllowedModels())];
    return sendJson(res, 200, {
      object: "list",
      data: ids.map((id) => ({ id, object: "model" })),
      probedAt: cached?.probedAt || null,
      total: cached?.total || ids.length,
      verified: !!(cached?.working?.length),
    });
  } catch (e) {
    sendJson(res, 502, { detail: `Lỗi tải model: ${e.message}` });
  }
}
export async function handleProbeModels(req, res) {
  const authUser = getAuthUser(req);
  if (!authUser) return sendJson(res, 401, { code: "auth_required", detail: "Tính năng này chỉ dành cho tài khoản đã đăng nhập" });
  try {
    const record = await probeModels();
    return sendJson(res, 200, record);
  } catch (e) {
    return sendJson(res, 502, { detail: "Không kiểm tra được danh sách model lúc này" });
  }
}
