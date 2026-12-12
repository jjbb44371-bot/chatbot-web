"use strict";
/* ===== Skills: bộ hướng dẫn nạp theo nhu cầu (chuẩn Agent Skills) =====
   Mỗi skill là một thư mục chứa SKILL.md với frontmatter `name` + `description`
   (agentskills.io) và thân bài là hướng dẫn; thư mục còn có thể chứa
   scripts/, references/, assets/ được nạp dần khi cần (progressive disclosure).
   Dạng tương thích OpenCode cũng được nhận: file phẳng <id>.md ở gốc thư mục
   skills và SKILL.md lồng trong thư mục nhóm (id là tên thư mục lá).
   Nguồn quét (thắng trước theo thứ tự): nguồn cấu hình trong skills.json
   (workspace rồi toàn cục), thư mục dự án .coding-agent/.opencode/.claude/
   .agents skills với quét lên các thư mục cha, thư mục global của người dùng,
   cuối cùng là thư mục skills tích hợp sẵn. HTTP catalog (như OpenCode) được
   tải về cache trong data/skill-cache khi có kết nối mạng. */
import fs from "node:fs";
import os from "node:os";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import path from "node:path";
import matter from "gray-matter";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CODING_AGENT_DIR = path.join(__dirname, "..", "..");
const GLOBAL_SKILLS_DIR = path.join(CODING_AGENT_DIR, "skills");
const GLOBAL_SKILLS_CONFIG = path.join(CODING_AGENT_DIR, "skills.json");
const CATALOG_CACHE_DIR = path.join(CODING_AGENT_DIR, "data", "skill-cache");
const MAX_BODY_LINES = 500;
const MAX_BODY_CHARS = 30000;
const MAX_WALK_DEPTH = 6;
const MAX_SUPPORTING_LISTED = 10;
const CATALOG_FILE_CAP = 1024 * 1024;
const CATALOG_ENTRIES_CAP = 50;

/* Đọc frontmatter bằng gray-matter (cùng thư viện OpenCode dùng cho kỹ năng
   và lệnh): YAML chuẩn gồm block scalar, chuỗi trích dẫn và map lồng nhau. */
function parseSkillFile(text, id) {
  let data = {};
  let body = String(text || "");
  try {
    const parsed = matter(String(text || ""));
    data = parsed.data || {};
    body = parsed.content || "";
  } catch {
    data = {};
    body = String(text || "");
  }
  const meta = {};
  if (data.metadata && typeof data.metadata === "object") {
    for (const [k, v] of Object.entries(data.metadata)) meta[k] = String(v);
  }
  const autoinvokeHidden =
    String(meta["opencode/autoinvoke"] || "").toLowerCase() === "false" ||
    String(data["disable-model-invocation"] || "").toLowerCase() === "true";
  const allowedToolsRaw = typeof data["allowed-tools"] === "string" ? data["allowed-tools"]
    : (typeof data.allowedTools === "string" ? data.allowedTools : "");
  return {
    id,
    name: typeof data.name === "string" ? data.name.trim() : "",
    description: typeof data.description === "string" ? data.description.trim() : "",
    license: typeof data.license === "string" ? data.license : "",
    compatibility: typeof data.compatibility === "string" ? data.compatibility : "",
    allowedTools: allowedToolsRaw ? allowedToolsRaw.split(/\s+/).filter(Boolean) : [],
    metadata: meta,
    autoinvokeHidden,
    body: String(body || "").trim(),
  };
}

/* Cảnh báo chuẩn Agent Skills (không chặn nạp — runtime vẫn linh hoạt như
   OpenCode V2): name 1-64 ký tự [a-z0-9-], không đầu/cuối là '-', không '--',
   khớp tên thư mục; description 1-1024 ký tự. */
function validateSkill(parsed, dirName) {
  const warnings = [];
  if (!parsed.name) warnings.push(`thiếu trường name (chuẩn Agent Skills yêu cầu)`);
  else {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(parsed.name)) warnings.push(`name không hợp lệ: ${parsed.name}`);
    if (parsed.name.length > 64) warnings.push(`name dài hơn 64 ký tự`);
    if (dirName && parsed.name !== dirName) warnings.push(`name "${parsed.name}" không khớp tên thư mục "${dirName}"`);
  }
  if (!parsed.description) warnings.push(`thiếu description (sẽ không được quảng cáo cho model)`);
  else if (parsed.description.length > 1024) warnings.push(`description dài hơn 1024 ký tự`);
  if (parsed.compatibility && parsed.compatibility.length > 500) warnings.push(`compatibility dài hơn 500 ký tự`);
  return warnings;
}

const PROJECT_SOURCE_DIRS = [".coding-agent", ".opencode", ".claude", ".agents"];

function parseSkillsConfigFile(file, baseDir) {
  try {
    const raw = JSON.parse(fs.readFileSync(file, "utf8"));
    const arr = Array.isArray(raw.sources) ? raw.sources : (Array.isArray(raw.skills) ? raw.skills : []);
    return arr.filter((s) => typeof s === "string" && s.trim()).map((s) => resolveSourceEntry(s.trim(), baseDir));
  } catch { return []; }
}

function resolveSourceEntry(entry, baseDir) {
  if (/^https?:\/\//i.test(entry)) return { kind: "http", url: entry.endsWith("/") ? entry : entry + "/" };
  if (entry.startsWith("~/")) return { kind: "dir", dir: path.join(os.homedir(), entry.slice(2)) };
  if (path.isAbsolute(entry)) return { kind: "dir", dir: entry };
  return { kind: "dir", dir: path.join(baseDir, entry) };
}

/* Thứ tự thắng trước: nguồn cấu hình workspace, thư mục dự án (từ workspace
   lên các thư mục cha), nguồn cấu hình toàn cục, thư mục global người dùng,
   cuối cùng thư mục tích hợp sẵn. */
function skillSources(workspaceRoot) {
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

function isSkippedEntry(name) {
  return name.startsWith(".") || name === "node_modules";
}

function registerParsed(byId, parsed, file, dirName, baseDir, scope) {
  if (byId.has(parsed.id)) return; // nguồn trước thắng
  const warnings = validateSkill(parsed, dirName);
  byId.set(parsed.id, { ...parsed, file, baseDir, scope: scope || "project", warnings });
}

function walkSource(byId, dir, depth, scope) {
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

function catalogCacheDirFor(url) {
  const hash = crypto.createHash("sha256").update(url).digest("hex").slice(0, 16);
  return path.join(CATALOG_CACHE_DIR, hash);
}

const catalogRefreshes = new Map();
function isSafeCatalogPath(p) {
  const s = String(p || "");
  return s.length > 0 && !s.startsWith("/") && !s.includes("\\") && !s.split("/").includes("..");
}

async function refreshCatalog(url) {
  const base = url.endsWith("/") ? url : url + "/";
  const baseOrigin = new URL(base).origin;
  const idxRes = await fetch(new URL("index.json", base), { signal: AbortSignal.timeout(15000) });
  if (!idxRes.ok) throw new Error(`HTTP ${idxRes.status}`);
  const index = await idxRes.json();
  const entries = Array.isArray(index?.skills) ? index.skills.slice(0, CATALOG_ENTRIES_CAP) : [];
  const cacheDir = catalogCacheDirFor(base);
  fs.mkdirSync(cacheDir, { recursive: true });
  for (const entry of entries) {
    const name = String(entry?.name || "");
    const version = String(entry?.version || "1");
    const files = Array.isArray(entry?.files) ? entry.files.filter(isSafeCatalogPath) : [];
    if (!/^[a-z0-9][a-z0-9-]*$/.test(name) || !files.length) continue;
    const metaPath = path.join(cacheDir, name + ".meta.json");
    let needDownload = true;
    try {
      const meta = JSON.parse(fs.readFileSync(metaPath, "utf8"));
      needDownload = !(meta.version === version && JSON.stringify(meta.files) === JSON.stringify(files));
    } catch {}
    if (!needDownload) continue;
    const entryDir = path.join(cacheDir, name);
    fs.rmSync(entryDir, { recursive: true, force: true });
    for (const file of files) {
      const fileUrl = new URL(`${name}/${file}`, base);
      if (fileUrl.origin !== baseOrigin) continue; // same-origin như OpenCode
      const res = await fetch(fileUrl, { signal: AbortSignal.timeout(15000) });
      if (!res.ok) throw new Error(`HTTP ${res.status} khi tải ${file}`);
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.byteLength > CATALOG_FILE_CAP) throw new Error(`File catalog quá lớn: ${file}`);
      const dest = path.join(entryDir, file);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, buf);
    }
    fs.writeFileSync(metaPath, JSON.stringify({ version, files }));
  }
}

function triggerCatalogRefresh(url) {
  if (catalogRefreshes.has(url)) return;
  const p = refreshCatalog(url).catch(() => {}).finally(() => catalogRefreshes.delete(url));
  catalogRefreshes.set(url, p);
}

/* Tải mới mọi HTTP catalog đã cấu hình (gọi lúc khởi động máy chủ cho phần
   toàn cục và ngầm khi phát hiện nguồn http lúc quét). */
async function refreshSkillSources(workspaceRoot) {
  const jobs = [];
  for (const s of skillSources(workspaceRoot || CODING_AGENT_DIR)) {
    if (s.kind === "http") jobs.push(refreshCatalog(s.url).catch(() => {}));
  }
  await Promise.allSettled(jobs);
}

function discoverSkills(workspaceRoot) {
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

function findSkill(workspaceRoot, id) {
  const wanted = String(id || "").trim();
  if (!wanted || wanted.includes("/") || wanted.includes("\\") || wanted.includes("..")) return null;
  return discoverSkills(workspaceRoot).find((s) => s.id === wanted) || null;
}

/* Danh sách quảng cáo cho model: chỉ skill có description, không ẩn bởi
   autoinvoke, và không thuộc thư mục global của người dùng (vẫn nạp được
   theo id khi nhắc trực tiếp) để tránh làm phình ngữ cảnh. */
function advertisedSkills(skills) {
  return skills.filter((s) => s.description && !s.autoinvokeHidden && s.scope !== "global-home");
}

function listSupportingFiles(baseDir, ownFile) {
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

function sliceBody(body) {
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

function readSkill(workspaceRoot, id) {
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

export {
  discoverSkills, advertisedSkills, readSkill, findSkill, validateSkill, parseSkillFile,
  refreshSkillSources, GLOBAL_SKILLS_DIR,
};
