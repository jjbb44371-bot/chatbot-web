"use strict";
/* ===== Bộ nhớ bền vững theo người dùng (lớp HEMRSS) =====
   Mỗi tài khoản có hai file Markdown trong data/memory/<userId>/:
   - MEMORY.md: ký ức công việc/dự án mà agent tự ghi nhận.
   - USER.md: sở thích/thông tin người dùng.
   Đọc để tiêm ngữ cảnh bị cap mỗi file 4000 ký tự; ghi nguyên tử (tmp+rename).
   baseDir tuỳ chọn = thư mục gốc memory (mặc định <coding-agent>/data/memory),
   chủ yếu để test bằng thư mục tạm mà không chạm dữ liệu thật. */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_BASE_DIR = path.join(__dirname, "..", "..", "data", "memory");
const CAP_CHARS = 4000;
const MAX_LINES = 200;

function normalizeUserId(userId) {
  const n = typeof userId === "string" && /^\d+$/.test(userId.trim())
    ? Number(userId.trim())
    : userId;
  if (typeof n !== "number" || !Number.isInteger(n) || n <= 0)
    throw new TypeError("userId phải là số nguyên dương");
  return n;
}

function resolveBaseDir(baseDir) {
  return baseDir ? String(baseDir) : DEFAULT_BASE_DIR;
}

function memoryPaths(userId, baseDir) {
  const id = normalizeUserId(userId);
  const dir = path.join(resolveBaseDir(baseDir), String(id));
  const memory = path.join(dir, "MEMORY.md");
  const user = path.join(dir, "USER.md");
  return { dir, memory, user, memoryPath: memory, userPath: user };
}

function readFileOrEmpty(filePath) {
  try { return fs.readFileSync(filePath, "utf8"); } catch { return ""; }
}

function capText(text) {
  const s = String(text || "");
  return s.length > CAP_CHARS ? s.slice(0, CAP_CHARS) : s;
}

function readRaw(userId, baseDir) {
  const p = memoryPaths(userId, baseDir);
  return {
    paths: p,
    memory: readFileOrEmpty(p.memory),
    user: readFileOrEmpty(p.user),
  };
}

function readMemory(userId, baseDir) {
  const raw = readRaw(userId, baseDir);
  const memory = capText(raw.memory);
  const user = capText(raw.user);
  const combined = [memory, user].filter((s) => s.trim()).join("\n\n");
  return { memory, user, combined };
}

function formatMemoryForDisplay(userId, baseDir) {
  const raw = readRaw(userId, baseDir);
  return { memory: raw.memory, user: raw.user };
}

function memorySnapshotText(userId, baseDir) {
  const { memory, user } = readMemory(userId, baseDir);
  const parts = [];
  if (memory.trim())
    parts.push("## Bộ nhớ làm việc (MEMORY.md)\n" + memory.trim());
  if (user.trim())
    parts.push("## Hồ sơ người dùng (USER.md)\n" + user.trim());
  return parts.join("\n\n");
}

function targetFile(paths, target) {
  const t = target === undefined || target === null || target === "" ? "memory" : String(target);
  if (t === "memory") return { key: "memory", filePath: paths.memory };
  if (t === "user") return { key: "user", filePath: paths.user };
  throw new Error(`target không hợp lệ: ${t} (chỉ nhận "memory" hoặc "user")`);
}

function writeAtomic(filePath, content) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = filePath + "." + process.pid + "." + crypto.randomUUID() + ".tmp";
  fs.writeFileSync(tmp, content, "utf8");
  fs.renameSync(tmp, filePath);
}

function toBulletLines(content) {
  return String(content ?? "")
    .split(/\r\n?|\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => (line.startsWith("- ") || line === "-" ? line : "- " + line));
}

function applyMemoryAction(userId, options = {}) {
  const { action, target, content, oldText, baseDir } = options || {};
  const paths = memoryPaths(userId, baseDir);
  const { key, filePath } = targetFile(paths, target);
  const act = String(action || "");
  const current = readFileOrEmpty(filePath);

  if (act === "read") {
    return { ok: true, action: act, target: key, content: current, path: filePath };
  }

  if (act === "add") {
    const bullets = toBulletLines(content);
    if (!bullets.length) throw new Error("Nội dung thêm vào bộ nhớ trống");
    const lines = current.split(/\r\n?|\n/);
    while (lines.length && lines[lines.length - 1] === "") lines.pop();
    const existing = new Set(lines.map((l) => l.trim()));
    let added = 0;
    for (const bullet of bullets) {
      if (existing.has(bullet)) continue; // không trùng lặp nguyên văn
      lines.push(bullet);
      existing.add(bullet);
      added++;
    }
    const kept = lines.slice(-MAX_LINES);
    const next = kept.length ? kept.join("\n") + "\n" : "";
    if (added > 0) writeAtomic(filePath, next);
    return { ok: true, action: act, target: key, content: readFileOrEmpty(filePath), path: filePath, added };
  }

  if (act === "replace") {
    const needle = String(oldText ?? "");
    if (!needle) throw new Error("Thiếu oldText để thay thế trong bộ nhớ");
    const idx = current.indexOf(needle);
    if (idx < 0) throw new Error("Không tìm thấy đoạn văn bản cần thay thế trong bộ nhớ");
    const replacement = String(content ?? "");
    const next = current.slice(0, idx) + replacement + current.slice(idx + needle.length);
    writeAtomic(filePath, next);
    return { ok: true, action: act, target: key, content: next, path: filePath, replaced: true };
  }

  if (act === "remove") {
    const needle = String(oldText ?? "");
    if (!needle) throw new Error("Thiếu oldText để xoá khỏi bộ nhớ");
    const lines = current.split(/\r\n?|\n/);
    const kept = lines.filter((line) => !line.includes(needle));
    const removed = lines.length - kept.length;
    if (removed > 0) {
      while (kept.length && kept[kept.length - 1] === "") kept.pop();
      writeAtomic(filePath, kept.length ? kept.join("\n") + "\n" : "");
    }
    return { ok: true, action: act, target: key, content: readFileOrEmpty(filePath), path: filePath, removed };
  }

  throw new Error(`action không hợp lệ: ${act} (chỉ nhận add/replace/remove/read)`);
}

export {
  CAP_CHARS, MAX_LINES, DEFAULT_BASE_DIR,
  memoryPaths, readMemory, applyMemoryAction,
  memorySnapshotText, formatMemoryForDisplay,
};
