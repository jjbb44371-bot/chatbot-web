"use strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import matter from "gray-matter";
import { parseSkillFile, validateSkill } from "./skill-parse.js";
const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const CODING_AGENT_DIR = path.join(__dirname, "..", "..");
export const GLOBAL_SKILLS_DIR = path.join(CODING_AGENT_DIR, "skills");
export const GLOBAL_SKILLS_CONFIG = path.join(CODING_AGENT_DIR, "skills.json");
export const CATALOG_CACHE_DIR = path.join(CODING_AGENT_DIR, "data", "skill-cache");
export const MAX_BODY_LINES = 500;
export const MAX_BODY_CHARS = 30000;
export const MAX_WALK_DEPTH = 6;
export const MAX_SUPPORTING_LISTED = 10;
export const CATALOG_FILE_CAP = 1024 * 1024;
export const CATALOG_ENTRIES_CAP = 50;

export const PROJECT_SOURCE_DIRS = [".coding-agent", ".opencode", ".claude", ".agents"];

export function parseSkillsConfigFile(file, baseDir) {
  try {
    const raw = JSON.parse(fs.readFileSync(file, "utf8"));
    const arr = Array.isArray(raw.sources) ? raw.sources : (Array.isArray(raw.skills) ? raw.skills : []);
    return arr.filter((s) => typeof s === "string" && s.trim()).map((s) => resolveSourceEntry(s.trim(), baseDir));
  } catch { return []; }
}

export function resolveSourceEntry(entry, baseDir) {
  if (/^https?:\/\//i.test(entry)) return { kind: "http", url: entry.endsWith("/") ? entry : entry + "/" };
  if (entry.startsWith("~/")) return { kind: "dir", dir: path.join(os.homedir(), entry.slice(2)) };
  if (path.isAbsolute(entry)) return { kind: "dir", dir: entry };
  return { kind: "dir", dir: path.join(baseDir, entry) };
}

/* Thứ tự thắng trước: nguồn cấu hình workspace, thư mục dự án (từ workspace
   lên các thư mục cha), nguồn cấu hình toàn cục, thư mục global người dùng,
   cuối cùng thư mục tích hợp sẵn. */
export function skillSources(workspaceRoot) {
  const out = [];
  const seen = new Set();
  const push = (entry) => {
    const key = entry.kind === "http" ? "http:" + entry.url : "dir:" + entry.dir;
    if (seen.has(key)) return;
    seen.add(key);
    out.push(entry);
  };
  if (workspaceRoot) {
    for (const s of parseSkillsConfigFile(path.join(workspaceRoot, ".coding-agent", "skills.json"), workspaceRoot))
      push({ ...s, scope: "project" });
  }
  if (workspaceRoot) {
    const ancestors = [];
    let cur = path.resolve(workspaceRoot);
    while (true) {
      ancestors.push(cur);
      const parent = path.dirname(cur);
      if (parent === cur) break;
      cur = parent;
    }
    for (const typeDir of PROJECT_SOURCE_DIRS)
      for (const anc of ancestors)
        push({ kind: "dir", dir: path.join(anc, typeDir, "skills"), scope: "project" });
  }
  for (const s of parseSkillsConfigFile(GLOBAL_SKILLS_CONFIG, CODING_AGENT_DIR))
    push({ ...s, scope: s.kind === "http" ? "catalog" : "global-config" });
  const home = os.homedir();
  for (const dir of [
    path.join(home, ".config", "opencode", "skills"),
    path.join(home, ".claude", "skills"),
    path.join(home, ".agents", "skills"),
  ]) push({ kind: "dir", dir, scope: "global-home" });
  push({ kind: "dir", dir: GLOBAL_SKILLS_DIR, scope: "builtin" });
  return out;
}

export function isSkippedEntry(name) {
  return name.startsWith(".") || name === "node_modules";
}

export function registerParsed(byId, parsed, file, dirName, baseDir, scope) {
  if (byId.has(parsed.id)) return; // nguồn trước thắng
  const warnings = validateSkill(parsed, dirName);
  byId.set(parsed.id, { ...parsed, file, baseDir, scope: scope || "project", warnings });
}

export function walkSource(byId, dir, depth, scope) {
  if (depth > MAX_WALK_DEPTH) return;
  let entries = [];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  entries.sort((a, b) => a.name.localeCompare(b.name));
  for (const e of entries) {
    if (isSkippedEntry(e.name)) continue;
    const full = path.join(dir, e.name);
    if (e.isFile() && e.name.endsWith(".md") && e.name !== "SKILL.md") {
      const id = e.name.slice(0, -3);
      if (!id || byId.has(id)) continue;
      try {
        const parsed = parseSkillFile(fs.readFileSync(full, "utf8"), id);
        registerParsed(byId, parsed, full, null, dir, scope);
      } catch {}
    } else if (e.isDirectory()) {
      const skillFile = path.join(full, "SKILL.md");
      if (fs.existsSync(skillFile)) {
        const id = e.name;
        if (!byId.has(id)) {
          try {
            const parsed = parseSkillFile(fs.readFileSync(skillFile, "utf8"), id);
            registerParsed(byId, parsed, skillFile, e.name, full, scope);
          } catch {}
        }
        continue; // không quét tiếp bên trong một thư mục skill
      }
      walkSource(byId, full, depth + 1, scope); // thư mục nhóm
    }
  }
}
