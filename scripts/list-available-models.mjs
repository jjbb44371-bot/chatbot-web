#!/usr/bin/env node
/**
 * list-available-models.mjs — Xuất danh sách model khả dụng từ nhiều nguồn.
 *
 * Cách dùng:
 *   node scripts/list-available-models.mjs [--from db|builtin|file] [--file <đường-dẫn-json>] [--json]
 *
 * Tham số:
 *   --from db        (mặc định) đọc cache `model_health` trong data/chatbot.db bằng node:sqlite
 *                    ở chế độ chỉ-đọc; DB chưa có cache thì dùng danh sách dự phòng bên dưới
 *                    và ghi rõ nguồn là "builtin-fallback" để không gây nhầm là dữ liệu thật.
 *   --from builtin   chỉ in danh sách model đã kiểm chứng cứng trong script này.
 *   --from file      đọc file JSON hình dạng models.dev ({"openai":{"models":{...}}}) hoặc
 *                    OpenAI {"data":[{"id":...}]} hoặc mảng chuỗi / mảng object có trường id.
 *   --file <path>    file JSON cho --from file (bắt buộc khi dùng --from file).
 *   --json           in JSON {"source":..., "models":[...]} thay vì danh sách từng dòng.
 *   --help, -h       hiện hướng dẫn này
 *
 * Biến môi trường:
 *   CHATBOT_DB       đường dẫn tới chatbot.db (mặc định: <gốc dự án>/data/chatbot.db)
 *
 * Script chỉ đọc, không gọi mạng, không cần token và không in bất kỳ khoá nào.
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

// Model đã kiểm chứng chạy được với khoá hiện tại (ghi trong AGENTS.md mục 8).
const BUILTIN_VERIFIED = [
  "minimaxai/minimax-m3.1-flash",
  "nvidia/nemotron-3.5-super-vl-120b-a12b",
  "thinkingmachines/inkling-2-small",
];

function usage(msg) {
  if (msg) console.error(msg);
  console.log("list-available-models.mjs [--from db|builtin|file] [--file <json>] [--json]");
  process.exit(2);
}

const argv = process.argv.slice(2);
if (argv.includes("--help") || argv.includes("-h")) {
  console.log("list-available-models.mjs [--from db|builtin|file] [--file <json>] [--json]");
  console.log("Mặc định đọc cache model_health trong chatbot.db (chỉ-đọc); chưa có cache sẽ dùng danh sách dự phòng và báo rõ nguồn.");
  process.exit(0);
}
let from = "db";
let fileArg = null;
let asJson = false;
for (let i = 0; i < argv.length; i++) {
  const arg = argv[i];
  if (arg === "--from") from = argv[++i] ?? "";
  else if (arg.startsWith("--from=")) from = arg.slice("--from=".length);
  else if (arg === "--file") fileArg = argv[++i] ?? null;
  else if (arg.startsWith("--file=")) fileArg = arg.slice("--file=".length);
  else if (arg === "--json") asJson = true;
  else usage(`Tham số không nhận dạng được: ${arg}`);
}
if (!["db", "builtin", "file"].includes(from)) usage(`--from phải là db|builtin|file, nhận được: ${from}`);
if (from === "file" && !fileArg) usage("--from file cần thêm --file <đường-dẫn-json>.");

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** Trích danh sách id model từ mọi hình dạng JSON thường gặp. */
export function extractModelIds(json) {
  const ids = new Set();
  const addObject = (obj) => {
    if (!obj || typeof obj !== "object") return;
    if (typeof obj.id === "string" && obj.id) ids.add(obj.id);
  };
  if (Array.isArray(json)) {
    for (const item of json) {
      if (typeof item === "string" && item) ids.add(item);
      else addObject(item);
    }
    return [...ids];
  }
  if (json && typeof json === "object") {
    if (Array.isArray(json.data)) json.data.forEach(addObject);
    if (Array.isArray(json.models)) {
      for (const item of json.models) {
        if (typeof item === "string" && item) ids.add(item);
        else addObject(item);
      }
    }
    // Hình dạng models.dev: { provider: { models: { modelId: {...} } } }
    for (const [provider, value] of Object.entries(json)) {
      if (value && typeof value === "object" && value.models && typeof value.models === "object" && !Array.isArray(value.models)) {
        for (const modelId of Object.keys(value.models)) ids.add(`${provider}/${modelId}`);
      }
    }
  }
  return [...ids];
}

function modelsFromDb() {
  const dbPath = process.env.CHATBOT_DB || path.join(projectRoot, "data", "chatbot.db");
  if (!fs.existsSync(dbPath)) return { ids: [], note: `không thấy ${dbPath}` };
  let DatabaseSync;
  try {
    ({ DatabaseSync } = requireNodeSqlite());
  } catch {
    return { ids: [], note: "node:sqlite không khả dụng trong bản Node này" };
  }
  const db = new DatabaseSync(dbPath, { readOnly: true });
  try {
    const row = db.prepare("SELECT value FROM settings WHERE key = 'model_health' LIMIT 1").get();
    if (!row || !row.value) return { ids: [], note: "DB chưa có cache model_health" };
    const parsed = JSON.parse(String(row.value));
    return { ids: extractModelIds(parsed), note: null };
  } catch (err) {
    return { ids: [], note: `đọc cache model_health thất bại: ${err.message}` };
  } finally {
    db.close();
  }
}

// ESM không có require toàn cục trong mọi bản Node; nạp node:sqlite bằng createRequire.
function requireNodeSqlite() {
  const require = createRequire(import.meta.url);
  return require("node:sqlite");
}

let source;
let models;
if (from === "builtin") {
  source = "builtin";
  models = [...BUILTIN_VERIFIED];
} else if (from === "file") {
  const resolved = path.resolve(fileArg);
  if (!fs.existsSync(resolved)) {
    console.error(`Không tìm thấy file JSON: ${resolved}`);
    process.exit(1);
  }
  source = `file:${path.basename(resolved)}`;
  models = extractModelIds(JSON.parse(fs.readFileSync(resolved, "utf8")));
} else {
  const { ids, note } = modelsFromDb();
  if (ids.length) {
    source = "db:model_health";
    models = ids;
  } else {
    source = "builtin-fallback";
    models = [...BUILTIN_VERIFIED];
    console.error(`Lưu ý: ${note || "cache trống"} — đang dùng danh sách dự phòng cứng (chưa phải cache thật).`);
  }
}

models.sort();
if (asJson) {
  console.log(JSON.stringify({ source, count: models.length, models }, null, 2));
} else {
  console.log(`# Nguồn: ${source}`);
  console.log(`# Tổng: ${models.length} model`);
  for (const id of models) console.log(id);
}
