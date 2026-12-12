"use strict";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { isPrivateHost } from "../search.js";
export const ENGINE_ORDER = ["chrome", "lightpanda", "obscura", "h5i"];
export const ENGINE_INFO = {
  chrome: {
    label: "chrome (Google Chrome/Chromium qua CDP)",
    envName: "BROWSER_EXECUTABLE",
    hint: "cài Chromium/Google Chrome (chromium, chromium-browser, google-chrome...) vào PATH, hoặc đặt BROWSER_EXECUTABLE=/đường/dẫn/tới/chrome",
  },
  lightpanda: {
    label: "lightpanda (CDP server)",
    envName: "LIGHTPANDA_BIN",
    hint: "cài binary lightpanda (https://lightpanda.io) vào PATH, hoặc đặt LIGHTPANDA_BIN=/đường/dẫn/tới/lightpanda",
  },
  obscura: {
    label: "obscura (CDP server)",
    envName: "OBSCURA_BIN",
    hint: "cài binary obscura vào PATH, hoặc đặt OBSCURA_BIN=/đường/dẫn/tới/obscura",
  },
  h5i: {
    label: "h5i (CLI theo phiên)",
    envName: "H5I_BIN",
    hint: "cài h5i (lệnh `h5i browser ...`) hoặc h5i-browser (https://github.com/nocompiler-dev/h5i-browser) vào PATH, hoặc đặt H5I_BIN=/đường/dẫn/tới/h5i",
  },
};

const BROWSER_TOOLS = [
  {
    type: "function",
    function: {
      name: "browser_open",
      description: "Mở một trang web bằng trình duyệt headless và trả về bản chụp cấu trúc trang (tiêu đề, liên kết, nút, ô nhập kèm mã tham chiếu e0, e1...). Dùng mã tham chiếu để click/gõ ở browser_act. Hãy tự chọn nhân trình duyệt (engine) phù hợp với công việc ngay khi mở: chỉ đọc tài liệu, bấm liên kết hay điền form cơ bản thì chọn h5i (nhẹ nhất); trang thường cần chạy JavaScript thì chọn lightpanda hoặc obscura; cần độ tương thích cao nhất thì chọn chrome. Chỉ truyền engine khi đã cân nhắc; bỏ qua hoặc để \"auto\" thì hệ thống tự dùng nhân đầu tiên có sẵn theo thứ tự chrome → lightpanda → obscura → h5i.",
      parameters: {
        type: "object",
        properties: {
          url: { type: "string", description: "URL http/https cần mở" },
          engine: { type: "string", enum: ["auto", "chrome", "lightpanda", "obscura", "h5i"], description: "Nhân trình duyệt: hãy tự chọn theo công việc — \"h5i\" cho việc cơ bản (đọc trang, bấm liên kết, điền form đơn giản), \"lightpanda\"/\"obscura\" cho trang cần JavaScript, \"chrome\" cho độ tương thích cao nhất. Bỏ qua hoặc \"auto\" = hệ thống tự chọn nhân đầu tiên có sẵn. Chọn nhân chưa cài sẽ báo lỗi rõ ràng chứ không tự chuyển sang nhân khác." },
        },
        required: ["url"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "browser_snapshot",
      description: "Chụp lại cấu trúc hiện tại của một trang đã mở (sau khi click/điều hướng).",
      parameters: { type: "object", properties: { pageId: { type: "string", description: "Id trang nhận được từ browser_open" } }, required: ["pageId"] },
    },
  },
  {
    type: "function",
    function: {
      name: "browser_act",
      description: "Thao tác trên trang đã mở: click hoặc gõ chữ vào phần tử theo mã tham chiếu (ref) từ bản chụp gần nhất; hoặc navigate tới URL mới.",
      parameters: {
        type: "object",
        properties: {
          pageId: { type: "string" },
          action: { type: "string", enum: ["click", "type", "navigate"], description: "Hành động cần làm" },
          ref: { type: "string", description: "Mã tham chiếu phần tử, ví dụ e3 (bắt buộc với click/type)" },
          value: { type: "string", description: "Nội dung gõ vào với action=type; URL đích với action=navigate" },
        },
        required: ["pageId", "action"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "browser_screenshot",
      description: "Chụp ảnh màn hình trang đã mở, lưu PNG vào thư mục screenshots/ trong workspace và trả về đường dẫn. Sau đó dùng read để xem ảnh nếu model đọc được ảnh.",
      parameters: { type: "object", properties: { pageId: { type: "string" } }, required: ["pageId"] },
    },
  },
  {
    type: "function",
    function: {
      name: "browser_close",
      description: "Đóng một trang đã mở (hoặc toàn bộ trình duyệt nếu không truyền pageId).",
      parameters: { type: "object", properties: { pageId: { type: "string" } } },
    },
  },
];

const NO_BROWSER_TEXT = "Chưa có nhân trình duyệt nào trên máy chủ này (đã kiểm tra chrome, lightpanda, obscura, h5i). Công cụ browser cần một trong bốn nhân này — ví dụ Chromium headless, hoặc đặt biến môi trường BROWSER_EXECUTABLE / LIGHTPANDA_BIN / OBSCURA_BIN / H5I_BIN trỏ tới binary — hãy báo rõ điều này cho người dùng thay vì đoán nội dung trang.";

export const CHROME_CANDIDATES = ["chromium", "chromium-browser", "google-chrome", "google-chrome-stable", "chrome"];

export function isFile(p) {
  try { return !!p && fs.statSync(p).isFile(); } catch { return false; }
}

export function findInPath(env, names) {
  const dirs = String(env?.PATH || "").split(path.delimiter).filter(Boolean);
  for (const dir of dirs) {
    for (const name of names) {
      const full = path.join(dir, name);
      if (isFile(full)) return full;
    }
  }
  return null;
}

export function findBrowserExecutable(env = process.env) {
  const fromEnv = String(env.BROWSER_EXECUTABLE || "").trim();
  if (fromEnv && isFile(fromEnv)) return fromEnv;
  return findInPath(env, CHROME_CANDIDATES);
}

/* Giải một binary nhân: env ghi đè thắng PATH; env đặt mà file không tồn tại
   thì coi như chưa cài (kèm ghi chú trong hint qua trường envMissing). */
export function resolveEngineBin(env, engineId, pathNames) {
  const info = ENGINE_INFO[engineId];
  const fromEnv = String(env[info.envName] || "").trim();
  if (fromEnv) {
    if (isFile(fromEnv)) return { bin: fromEnv, fromEnv: true, envValue: fromEnv };
    return { bin: null, fromEnv: true, envValue: fromEnv, envMissing: true };
  }
  const found = findInPath(env, pathNames);
  return { bin: found, fromEnv: false };
}

let detectCache = null; // {signature, engines}
export function detectEngines(env = process.env) {
  const signature = [env.PATH, env.BROWSER_EXECUTABLE, env.LIGHTPANDA_BIN, env.OBSCURA_BIN, env.H5I_BIN].join("\0");
  if (env === process.env && detectCache && detectCache.signature === signature) return detectCache.engines;
  const chromeBin = findBrowserExecutable(env);
  const chromeEnv = String(env.BROWSER_EXECUTABLE || "").trim();
  const defs = [
    { id: "chrome", available: !!chromeBin, bin: chromeBin, envMissing: !!chromeEnv && !isFile(chromeEnv), envValue: chromeEnv },
    { id: "lightpanda", ...resolveEngineBin(env, "lightpanda", ["lightpanda"]) },
    { id: "obscura", ...resolveEngineBin(env, "obscura", ["obscura"]) },
    { id: "h5i", ...resolveEngineBin(env, "h5i", ["h5i", "h5i-browser"]) },
  ];
  const engines = defs.map((d) => {
    const info = ENGINE_INFO[d.id];
    let hint = info.hint;
    if (d.envMissing) hint += ` (đã đặt ${info.envName}=${d.envValue} nhưng đường dẫn không tồn tại/không phải file)`;
    return { id: d.id, label: info.label, available: !!d.available || !!d.bin, bin: d.bin || null, hint };
  });
  if (env === process.env) detectCache = { signature, engines };
  return engines;
}

/* Hàm thuần: chọn nhân theo yêu cầu + danh sách nhân đang có.
   "auto" → ưu tiên chrome → lightpanda → obscura → h5i; không có nhân nào → null.
   Chọn tay nhân chưa có → null (browserOpen tự soạn thông báo, không rơi xuống nhân khác).
   Tên nhân không hợp lệ → ném lỗi liệt kê giá trị hợp lệ. */
export function chooseEngine(requested, availableIds) {
  const req = String(requested ?? "auto").trim().toLowerCase() || "auto";
  if (req !== "auto" && !ENGINE_ORDER.includes(req)) {
    throw new Error(`Nhân trình duyệt không hợp lệ: "${requested}". Giá trị hợp lệ: auto, chrome, lightpanda, obscura, h5i.`);
  }
  const avail = Array.isArray(availableIds) ? availableIds : [];
  if (req === "auto") return ENGINE_ORDER.find((id) => avail.includes(id)) || null;
  return avail.includes(req) ? req : null;
}

export function engineListText(detected) {
  return detected.map((d) => `- ${d.id}: ${d.available ? `đã cài (${d.bin || "trong PATH"})` : `chưa cài — ${d.hint}`}`).join("\n");
}

export function noEngineMessage(requested, detected) {
  const req = String(requested ?? "auto").trim().toLowerCase() || "auto";
  const avail = detected.filter((d) => d.available);
  const lines = [];
  if (req !== "auto") {
    lines.push(`Nhân trình duyệt "${req}" chưa được cài trên máy chủ này nên không thể dùng theo yêu cầu chọn tay (hệ thống không tự chuyển sang nhân khác).`);
  } else {
    lines.push("Chưa có nhân trình duyệt nào trên máy chủ này (đã kiểm tra cả 4 nhân: chrome, lightpanda, obscura, h5i).");
  }
  lines.push(avail.length ? `Các nhân đang có: ${avail.map((d) => d.id).join(", ")}.` : "Hiện không có nhân nào khả dụng.");
  lines.push("", "Trạng thái từng nhân:" + "\n" + engineListText(detected));
  lines.push("", "Hãy báo rõ điều này cho người dùng thay vì đoán nội dung trang.");
  return lines.join("\n");
}

export function assertPublicUrl(urlStr) {
  let u;
  try { u = new URL(String(urlStr || "")); } catch { throw new Error("URL không hợp lệ"); }
  if (!["http:", "https:"].includes(u.protocol)) throw new Error("Chỉ hỗ trợ http/https");
  if (isPrivateHost(u.hostname)) throw new Error("Địa chỉ nội bộ/metadata không được truy cập bằng trình duyệt");
  return u.href;
}


export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.once("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const port = srv.address()?.port;
      srv.close(() => resolve(port));
    });
  });
}

