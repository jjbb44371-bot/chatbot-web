#!/usr/bin/env node
/**
 * format-models-table.mjs — Định dạng lại danh sách model thành bảng Markdown.
 *
 * Cách dùng:
 *   node scripts/format-models-table.mjs <file-json-hoặc-txt|-> [--sort alpha|none] [--title <tiêu-đề>] [--demo]
 *
 * Tham số:
 *   <file>        file JSON (mảng chuỗi, {"data":[{"id":...}]}, {"models":[...]},
 *                 hoặc object models.dev lồng nhau) hoặc file chữ từng dòng một model.
 *                 Dùng "-" để đọc từ stdin.
 *   --sort alpha  sắp xếp id tăng dần (mặc định: giữ nguyên thứ tự đọc, khi đọc stdin chữ thì
 *                 tự sắp xếp vì nguồn chữ thường đã có thứ tự đó; --sort none để giữ nguyên)
 *   --title <t>   tiêu đề hiển thị trên bảng (mặc định "Danh sách model")
 *   --demo        dùng danh sách model đã kiểm chứng dựng sẵn trong script để xem mẫu đầu ra
 *   --help, -h    hiện hướng dẫn này
 *
 * Đầu ra: tiêu đề, dòng tổng số, rồi bảng | # | Provider | Model | ID |
 * (provider/model tách theo dấu "/" đầu tiên; ID không có "/" thì Provider để trống).
 */
import fs from "node:fs";

const BUILTIN_DEMO = [
  "minimaxai/minimax-m3.1-flash",
  "nvidia/nemotron-3.5-super-vl-120b-a12b",
  "thinkingmachines/inkling-2-small",
];

const argv = process.argv.slice(2);
if (argv.includes("--help") || argv.includes("-h")) {
  console.log('format-models-table.mjs <file|-> [--sort alpha|none] [--title <t>] [--demo]');
  process.exit(0);
}

let input = null;
let sortMode = null;
let title = "Danh sách model";
let demo = false;
for (let i = 0; i < argv.length; i++) {
  const arg = argv[i];
  if (arg === "--demo") demo = true;
  else if (arg === "--sort") sortMode = argv[++i];
  else if (arg.startsWith("--sort=")) sortMode = arg.slice("--sort=".length);
  else if (arg === "--title") title = argv[++i] ?? title;
  else if (arg.startsWith("--title=")) title = arg.slice("--title=".length);
  else if (!arg.startsWith("-") || arg === "-") {
    if (input !== null) { console.error(`Nhiều file đầu vào: ${arg}`); process.exit(2); }
    input = arg;
  } else {
    console.error(`Tham số không nhận dạng được: ${arg}`);
    process.exit(2);
  }
}
if (sortMode !== null && !["alpha", "none"].includes(sortMode)) {
  console.error("--sort chỉ nhận alpha hoặc none.");
  process.exit(2);
}

function extractIdsFromJson(json) {
  const ids = [];
  const pushObj = (o) => { if (o && typeof o.id === "string" && o.id) ids.push(o.id); };
  if (Array.isArray(json)) {
    for (const item of json) {
      if (typeof item === "string" && item.trim()) ids.push(item.trim());
      else pushObj(item);
    }
  } else if (json && typeof json === "object") {
    if (Array.isArray(json.data)) json.data.forEach(pushObj);
    if (Array.isArray(json.models)) {
      for (const item of json.models) {
        if (typeof item === "string" && item.trim()) ids.push(item.trim());
        else pushObj(item);
      }
    }
    for (const [provider, value] of Object.entries(json)) {
      if (value && typeof value === "object" && value.models && typeof value.models === "object" && !Array.isArray(value.models)) {
        for (const modelId of Object.keys(value.models)) ids.push(`${provider}/${modelId}`);
      }
    }
  }
  return ids;
}

let rawText;
let fromTextLines = false;
if (demo) {
  rawText = BUILTIN_DEMO.join("\n");
  fromTextLines = true;
} else if (input === "-") {
  rawText = fs.readFileSync(0, "utf8");
} else if (input) {
  if (!fs.existsSync(input)) {
    console.error(`Không tìm thấy file đầu vào: ${input}`);
    process.exit(1);
  }
  rawText = fs.readFileSync(input, "utf8");
} else if (!process.stdin.isTTY) {
  rawText = fs.readFileSync(0, "utf8");
} else {
  console.error("Thiếu file đầu vào. Ví dụ: node scripts/format-models-table.mjs models.json --sort alpha");
  console.error("Hoặc: node scripts/list-available-models.mjs --from builtin | node scripts/format-models-table.mjs -");
  process.exit(2);
}

let ids;
const trimmed = rawText.trim();
if (!trimmed) {
  ids = [];
} else if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
  try {
    ids = extractIdsFromJson(JSON.parse(trimmed));
  } catch (err) {
    console.error(`Đầu vào trông như JSON nhưng parse lỗi: ${err.message}`);
    process.exit(1);
  }
} else {
  fromTextLines = true;
  ids = trimmed.split(/\r?\n/).map((s) => s.trim()).filter(Boolean)
    .filter((line) => !line.startsWith("#")); // bỏ dòng chú thích kiểu "# Nguồn: ..."
}

const effectiveSort = sortMode ?? (fromTextLines ? "alpha" : "none");
if (effectiveSort === "alpha") ids.sort((a, b) => a.localeCompare(b));

function cell(text) {
  return String(text).replace(/\|/g, "\\|").replace(/\s+/g, " ").trim();
}

console.log(`# ${title}`);
console.log("");
console.log(`Tổng số model: ${ids.length}`);
console.log("");
console.log("| # | Provider | Model | ID |");
console.log("| --- | --- | --- | --- |");
ids.forEach((id, i) => {
  const slash = id.indexOf("/");
  const provider = slash > 0 ? id.slice(0, slash) : "";
  const model = slash > 0 ? id.slice(slash + 1) : id;
  console.log(`| ${i + 1} | ${cell(provider)} | ${cell(model)} | ${cell(id)} |`);
});
