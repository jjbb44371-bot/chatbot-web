"use strict";
/* ===== Agent Harness: hooks trước/sau khi chạy công cụ =====
   Hook là điểm móc mở rộng của harness: mã máy chủ (không phải mã trong
   workspace) đăng ký hàm chạy trước (preTool — trả về một chuỗi hoặc
   { block } để chặn lời gọi) và/hoặc sau (postTool — có thể thay kết quả
   bằng chuỗi mới hoặc { resultText, status }). Hook được nạp từ thư mục
   data/harness-hooks cạnh coding-agent (riêng từng máy, ngoài git) hoặc
   qua registerHook() trong tiến trình. Tuyệt đối không nạp hook từ
   workspace của người dùng: hook chạy với quyền tiến trình máy chủ nên
   chỉ mã do chủ máy chủ đặt mới được tin cậy.
   Lỗi trong hook bị ghi log và bỏ qua (fail-open) để một hook hỏng không
   làm agent chết giữa chừng; hook muốn chặn cứng phải trả { block }. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HOOKS_DIR = process.env.HARNESS_HOOKS_DIR
  || path.join(__dirname, "..", "..", "..", "data", "harness-hooks");

const registered = [];
let fileHooksLoaded = false;

function normalizeHook(mod) {
  const candidates = [mod?.default, mod?.hook, mod];
  for (const c of candidates) {
    if (typeof c === "function") return { preTool: c };
    if (c && typeof c === "object" && (typeof c.preTool === "function" || typeof c.postTool === "function"))
      return { preTool: c.preTool, postTool: c.postTool };
  }
  return null;
}

/* Xem xét một lần duy nhất: nạp mọi file .js/.mjs trong thư mục hook theo
   thứ tự tên file. Thư mục trống/không tồn tại là trường hợp bình thường. */
export async function ensureFileHooksLoaded() {
  if (fileHooksLoaded) return;
  fileHooksLoaded = true;
  let names;
  try { names = await fs.promises.readdir(HOOKS_DIR); }
  catch { return; }
  for (const name of names.filter((n) => /\.m?js$/i.test(n)).sort()) {
    try {
      const mod = await import(pathToFileURL(path.join(HOOKS_DIR, name)).href);
      const hook = normalizeHook(mod);
      if (hook) registered.push(hook);
    } catch (e) {
      console.error(`[harness-hooks] nạp hook ${name} lỗi: ${e.message}`);
    }
  }
}

/* Đăng ký hook trong tiến trình (dùng cho máy chủ và kiểm thử). Trả về
   hàm huỷ đăng ký. */
export function registerHook(hook) {
  const normalized = normalizeHook(hook);
  if (!normalized) throw new Error("Hook phải là hàm hoặc { preTool, postTool }");
  registered.push(normalized);
  return () => {
    const i = registered.indexOf(normalized);
    if (i >= 0) registered.splice(i, 1);
  };
}

export function clearRegisteredHooks() { registered.length = 0; }

/* Chạy các hook preTool theo thứ tự đăng ký. Trả { block } khi một hook
   chặn lời gọi (chuỗi trả về, false, hoặc { block: "..." }). */
export async function runPreToolHooks(ctx) {
  await ensureFileHooksLoaded();
  for (const hook of registered) {
    if (typeof hook.preTool !== "function") continue;
    try {
      const r = await hook.preTool(ctx);
      if (typeof r === "string" && r.trim()) return { block: r };
      if (r === false) return { block: `Bị chặn bởi harness hook: công cụ ${ctx.toolName} không được phép chạy.` };
      if (r && typeof r === "object" && typeof r.block === "string" && r.block.trim())
        return { block: r.block };
    } catch (e) {
      console.error(`[harness-hooks] preTool của ${ctx.toolName} lỗi: ${e.message}`);
    }
  }
  return { block: null };
}

/* Chạy các hook postTool theo thứ tự đăng ký, cho phép mỗi hook thay
   resultText/status. Trả về { resultText, status } cuối cùng. */
export async function runPostToolHooks(ctx) {
  await ensureFileHooksLoaded();
  const current = { ...ctx };
  for (const hook of registered) {
    if (typeof hook.postTool !== "function") continue;
    try {
      const r = await hook.postTool({ ...current });
      if (typeof r === "string") current.resultText = r;
      else if (r && typeof r === "object") {
        if (typeof r.resultText === "string") current.resultText = r.resultText;
        if (typeof r.status === "string") current.status = r.status;
      }
    } catch (e) {
      console.error(`[harness-hooks] postTool của ${ctx.toolName} lỗi: ${e.message}`);
    }
  }
  return { resultText: current.resultText, status: current.status };
}
