"use strict";
import { getConfiguredProviders } from "./provider-catalog.js";
export function encodeModelId(providerId, modelId) {
  return `${providerId}/${modelId}`;
}

/* Định dạng lưu lựa chọn là "<provider>/<model>"; id cũ dạng trần của NVIDIA
   (vd "minimaxai/minimax-m3.1-flash" đã lưu từ trước) vẫn được nhận khi
   nhà cung cấp nvidia đã cấu hình. */
export async function resolveProvider(encodedId, providers = null) {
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
export function selectAutoModel({ providers, allowed, needsVision = false, needsTools = false } = {}) {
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
