"use strict";
import fs from "node:fs";
import path from "node:path";
import { CODING_AGENT_DIR, MAX_BODY_LINES, MAX_BODY_CHARS, MAX_SUPPORTING_LISTED, skillSources, walkSource, isSkippedEntry } from "./skill-sources.js";
import { refreshCatalog, triggerCatalogRefresh, catalogCacheDirFor } from "./skill-catalog.js";
export async function refreshSkillSources(workspaceRoot) {
  const jobs = [];
  for (const s of skillSources(workspaceRoot || CODING_AGENT_DIR)) {
    if (s.kind === "http") jobs.push(refreshCatalog(s.url).catch(() => {}));
  }
  await Promise.allSettled(jobs);
}

export function discoverSkills(workspaceRoot) {
  const byId = new Map();
  for (const src of skillSources(workspaceRoot)) {
    if (src.kind === "http") {
      triggerCatalogRefresh(src.url);
      walkSource(byId, catalogCacheDirFor(src.url), 0, "catalog");
    } else {
      walkSource(byId, src.dir, 0, src.scope);
    }
  }
  return [...byId.values()].sort((a, b) => a.id.localeCompare(b.id));
}

export function findSkill(workspaceRoot, id) {
  const wanted = String(id || "").trim();
  if (!wanted || wanted.includes("/") || wanted.includes("\\") || wanted.includes("..")) return null;
  return discoverSkills(workspaceRoot).find((s) => s.id === wanted) || null;
}

/* Danh sách quảng cáo cho model: chỉ skill có description, không ẩn bởi
   autoinvoke, và không thuộc thư mục global của người dùng (vẫn nạp được
   theo id khi nhắc trực tiếp) để tránh làm phình ngữ cảnh. */
export function advertisedSkills(skills) {
  return skills.filter((s) => s.description && !s.autoinvokeHidden && s.scope !== "global-home");
}

export function listSupportingFiles(baseDir, ownFile) {
  const out = [];
  const walk = (d, rel, depth) => {
    if (depth > 4 || out.length >= 200) return;
    let entries = [];
    try { entries = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const e of entries) {
      if (isSkippedEntry(e.name)) continue;
      const full = path.join(d, e.name);
      const childRel = rel ? rel + "/" + e.name : e.name;
      if (ownFile && path.resolve(full) === path.resolve(ownFile)) continue;
      if (e.isDirectory()) walk(full, childRel, depth + 1);
      else if (e.isFile()) out.push(childRel);
      if (out.length >= 200) return;
    }
  };
  walk(baseDir, "", 0);
  return out;
}

export function sliceBody(body) {
  const lines = String(body || "").split("\n");
  let sliced = lines;
  let note = "";
  if (lines.length > MAX_BODY_LINES) {
    sliced = lines.slice(0, MAX_BODY_LINES);
    note = `\n\n[... Thân bài bị cắt ở ${MAX_BODY_LINES} dòng đầu (tổng ${lines.length} dòng); phần chi tiết nên tách vào references/ để nạp dần.]`;
  }
  let text = sliced.join("\n");
  if (text.length > MAX_BODY_CHARS) {
    text = text.slice(0, MAX_BODY_CHARS);
    note += `\n\n[... Thân bài bị cắt ở trần ${MAX_BODY_CHARS} ký tự.]`;
  }
  return text + note;
}

export function readSkill(workspaceRoot, id) {
  const wanted = String(id || "").trim();
  if (!wanted || wanted.includes("/") || wanted.includes("\\") || wanted.includes(".."))
    throw new Error(`Tên skill không hợp lệ: ${id}`);
  const found = findSkill(workspaceRoot, wanted);
  if (!found) throw new Error(`Không tìm thấy skill: ${wanted}`);
  const lines = [`Nội dung skill "${found.id}":`, ""];
  if (found.name && found.name !== found.id) lines.push(`Tên hiển thị: ${found.name}`);
  if (found.compatibility) lines.push(`Tương thích: ${found.compatibility}`);
  if (found.allowedTools?.length) lines.push(`Công cụ được skill cho phép dùng trực tiếp (không cần duyệt lại trong lượt này): ${found.allowedTools.join(", ")}`);
  lines.push(`Thư mục gốc của skill: ${found.baseDir}`);
  const supporting = listSupportingFiles(found.baseDir, found.file);
  if (supporting.length) {
    const shown = supporting.slice(0, MAX_SUPPORTING_LISTED);
    lines.push(`File hỗ trợ đi kèm (đường dẫn tương đối từ thư mục gốc skill, đọc/chạy khi cần): ${shown.join(", ")}${supporting.length > shown.length ? ` (và ${supporting.length - shown.length} file khác)` : ""}`);
  }
  lines.push("", sliceBody(found.body));
  return lines.join("\n");
}

export { validateSkill, parseSkillFile } from "./skill-parse.js";
export { GLOBAL_SKILLS_DIR } from "./skill-sources.js";
