"use strict";
/* ===== Thực thi công cụ trong workspace =====
   Mọi đường dẫn đều bị jail trong thư mục workspace đã chọn: chuẩn hoá
   bằng realpath và chặn thoát ra ngoài (kể cả qua symlink). */
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import zlib from "node:zlib";
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import picomatch from "picomatch";
import { structuredPatch, formatPatch } from "diff";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/* PTY thật qua tiện ích script của util-linux (không cần biên dịch node-pty):
   chương trình con nhìn thấy terminal thật (isatty, màu sắc, tương tác hai
   chiều qua stdin). script trả nguyên exit code của lệnh nhờ cờ -e. */
const SCRIPT_BIN = fs.existsSync("/usr/bin/script") ? "/usr/bin/script" : null;
function shellJoin(argv) {
  return argv.map((tok) => {
    const s = String(tok);
    return /^[A-Za-z0-9_@%+=:,./-]+$/.test(s) ? s : "'" + s.replace(/'/g, "'\\''") + "'";
  }).join(" ");
}
function stripAnsi(text) {
  return String(text)
    .replace(/\x1b\][^\x07\x1b]*(\x07|\x1b\\)/g, "")
    .replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, "")
    .replace(/\x1b[@-Z\\-_]/g, "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n");
}
function usePtyFor(args) {
  return args?.pty !== false && args?.pty !== "false" && !!SCRIPT_BIN;
}

const IMAGE_MIME = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif" };

/* Trích lớp chữ của PDF bằng cách giải nén các stream FlateDecode và gom
   toán tử hiển thị chữ Tj/TJ — đủ dùng cho PDF văn bản thông thường. */
function pdfUnescape(s) {
  return String(s)
    .replace(/\\n/g, "\n").replace(/\\r/g, " ")
    .replace(/\\\((.)/g, "$1").replace(/\\\)/g, ")").replace(/\\\\/g, "\\");
}
function extractPdfTextLegacy(buffer) {
  const raw = buffer.toString("latin1");
  const chunks = [];
  const streamRe = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let m;
  while ((m = streamRe.exec(raw))) {
    const buf = Buffer.from(m[1], "latin1");
    let data = null;
    try { data = zlib.inflateSync(buf); } catch { try { data = zlib.inflateRawSync(buf); } catch { data = buf; } }
    const txt = data.toString("latin1");
    const tjRe = /\(((?:\\.|[^()\\])*)\)\s*Tj/g;
    let mm;
    while ((mm = tjRe.exec(txt))) chunks.push(pdfUnescape(mm[1]));
    const tjArrRe = /\[([\s\S]*?)\]\s*TJ/g;
    while ((mm = tjArrRe.exec(txt))) {
      const parts = [...mm[1].matchAll(/\(((?:\\.|[^()\\])*)\)/g)].map((x) => pdfUnescape(x[1]));
      if (parts.length) chunks.push(parts.join(""));
    }
  }
  return chunks.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

/* Trích chữ PDF bằng pdfjs-dist (nạp lười khi đọc PDF đầu tiên để không làm
   chậm khởi động máy chủ); hỏng thì quay về bộ trích xuất dự phòng ở trên. */
async function extractPdfText(buffer) {
  try {
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const fontsPath = path.join(__dirname, "..", "..", "..", "node_modules", "pdfjs-dist", "standard_fonts") + path.sep;
    const doc = await pdfjs.getDocument({ data: new Uint8Array(buffer), standardFontDataUrl: fontsPath, verbosity: 0 }).promise;
    const pages = [];
    const maxPages = Math.min(doc.numPages, 100);
    for (let p = 1; p <= maxPages; p++) {
      const page = await doc.getPage(p);
      const tc = await page.getTextContent();
      let text = "";
      for (const item of tc.items) {
        if (typeof item.str !== "string") continue;
        text += item.str + (item.hasEOL ? "\n" : " ");
      }
      pages.push(text.trim());
      page.cleanup?.();
    }
    await doc.destroy?.().catch(() => {});
    const joined = pages.filter(Boolean).join("\n\n").replace(/\n{3,}/g, "\n\n").trim();
    if (joined) return joined;
  } catch {}
  return extractPdfTextLegacy(buffer);
}

const SKIP_DIRS = new Set(["node_modules", ".git", "data", "dist", "build", ".next"]);
const MAX_OUTPUT_CHARS = 12000;

function resolveInWorkspace(rootReal, relPath) {
  const rel = String(relPath ?? ".");
  const abs = path.resolve(rootReal, rel);
  // Chặn thoát bằng ../ hoặc đường dẫn tuyệt đối ra ngoài
  if (abs !== rootReal && !abs.startsWith(rootReal + path.sep))
    throw new Error(`Đường dẫn nằm ngoài workspace: ${rel}`);
  // Chặn symlink thoát: kiểm tra realpath của phần tử tồn tại gần nhất
  let existing = abs;
  while (!fs.existsSync(existing)) {
    const parent = path.dirname(existing);
    if (parent === existing) break;
    existing = parent;
  }
  const realExisting = fs.realpathSync(existing);
  const rest = path.relative(existing, abs);
  const realTarget = rest ? path.join(realExisting, rest) : realExisting;
  if (realTarget !== rootReal && !realTarget.startsWith(rootReal + path.sep))
    throw new Error(`Đường dẫn (qua symlink) nằm ngoài workspace: ${rel}`);
  return { abs: realTarget, rel: path.relative(rootReal, realTarget) || "." };
}

/* Đường dẫn cho các công cụ ĐỌC: trong workspace đi qua jail như cũ;
   ra ngoài workspace chỉ khi đã được duyệt (allowExternal) — sửa file không bao giờ dùng đường này. */
function resolveReadPath(rootReal, relPath, allowExternal = false) {
  if (!allowExternal) return resolveInWorkspace(rootReal, relPath);
  const abs = path.resolve(rootReal, String(relPath ?? "."));
  return { abs, rel: path.relative(rootReal, abs) || "." };
}

function listDir(rootReal, relPath = ".", allowExternal = false) {
  const { abs, rel } = resolveReadPath(rootReal, relPath, allowExternal);
  const stat = fs.statSync(abs);
  if (!stat.isDirectory()) throw new Error(`Không phải thư mục: ${rel}`);
  const entries = fs.readdirSync(abs, { withFileTypes: true })
    .filter((e) => !SKIP_DIRS.has(e.name))
    .sort((a, b) => (a.isDirectory() === b.isDirectory() ? a.name.localeCompare(b.name) : a.isDirectory() ? -1 : 1));
  const shown = entries.slice(0, 300).map((e) => e.isDirectory() ? `${e.name}/` : e.name);
  return `${rel}/  (${shown.length}${entries.length > shown.length ? `/${entries.length}` : ""} mục)\n` + shown.join("\n");
}

function readFile(rootReal, relPath, startLine, endLine, allowExternal = false) {
  const { abs, rel } = resolveReadPath(rootReal, relPath, allowExternal);
  const stat = fs.statSync(abs);
  if (!stat.isFile()) throw new Error(`Không phải file: ${rel}`);
  if (stat.size > 2 * 1024 * 1024) throw new Error(`File quá lớn (${stat.size} bytes): ${rel}`);
  const lines = fs.readFileSync(abs, "utf8").split("\n");
  const start = Math.max(1, Math.floor(Number(startLine) || 1));
  const end = Math.min(lines.length, Math.floor(Number(endLine) || start + 1999));
  const slice = lines.slice(start - 1, end);
  return (`${rel} (dòng ${start}-${end}/${lines.length})\n` +
    slice.map((line, i) => `${start + i}: ${line}`).join("\n")).slice(0, MAX_OUTPUT_CHARS);
}

function escapeRegExpChar(c) {
  return /[.+^${}()|[\]\\]/.test(c) ? "\\" + c : c;
}
/* Chuyển mẫu glob thành RegExp: dấu sao đôi khớp nhiều cấp thư mục, một dấu sao khớp trong một cấp, dấu hỏi một ký tự. */
function globToRegExp(pattern) {
  // picomatch (như nhiều công cụ tìm file khác): hỗ trợ cả **, *, ?, [set],
  // {a,b} và extglob — mẫu glob tự viết trước đây chỉ có *, **, ?. Giữ nguyên
  // hàm chuyển đổi này cho các nơi dùng cũ (grep include).
  return picomatch.makeRe(String(pattern || ""), { dot: true });
}
function matchGlob(relPath, pattern, dot) {
  return picomatch.isMatch(relPath, pattern, { dot: !!dot }) || picomatch.isMatch(path.basename(relPath), pattern, { dot: !!dot });
}

function collectFiles(startAbs, includeHidden = false) {
  const out = [];
  const stack = [startAbs];
  while (stack.length && out.length < 5000) {
    const dir = stack.pop();
    let entries = [];
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { continue; }
    for (const e of entries) {
      if (SKIP_DIRS.has(e.name)) continue;
      if (!includeHidden && e.name.startsWith(".")) continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) stack.push(full);
      else if (e.isFile()) out.push(full);
    }
  }
  return out;
}

/* read thống nhất như OpenCode: path là thư mục -> liệt kê; là file -> đọc theo offset/limit.
   Trần mỗi lượt: 2000 dòng và 50KiB, mỗi dòng cắt ở 2000 ký tự. */
async function readTool(rootReal, args, allowExternal = false) {
  const targetPath = args?.path || ".";
  const { abs, rel } = resolveReadPath(rootReal, targetPath, allowExternal);
  const stat = fs.statSync(abs);
  if (stat.isDirectory()) return listDir(rootReal, targetPath, allowExternal);
  if (!stat.isFile()) throw new Error(`Không phải file: ${rel}`);
  const ext = path.extname(rel).toLowerCase();
  if (IMAGE_MIME[ext]) {
    if (stat.size > 3 * 1024 * 1024) throw new Error(`Ảnh quá lớn (${stat.size} bytes): ${rel}`);
    return `__CODING_IMAGE__:${IMAGE_MIME[ext]}:${fs.readFileSync(abs).toString("base64")}`;
  }
  if (ext === ".pdf") {
    if (stat.size > 5 * 1024 * 1024) throw new Error(`PDF quá lớn (${stat.size} bytes): ${rel}`);
    const text = await extractPdfText(fs.readFileSync(abs));
    if (!text) throw new Error(`PDF không có lớp chữ trích xuất được: ${rel}`);
    return `${rel} (PDF — đã trích xuất chữ)\n${text.slice(0, 51200)}`;
  }
  if (stat.size > 2 * 1024 * 1024) throw new Error(`File quá lớn (${stat.size} bytes): ${rel}`);
  const allLines = fs.readFileSync(abs, "utf8").split("\n");
  const offset = Math.max(1, Math.floor(Number(args?.offset) || 1));
  const limit = Math.min(2000, Math.max(1, Math.floor(Number(args?.limit) || 2000)));
  const slice = allLines.slice(offset - 1, offset - 1 + limit)
    .map((line, i) => `${offset + i}: ${String(line).slice(0, 2000)}`);
  const header = `${rel} (dòng ${offset}-${Math.min(allLines.length, offset - 1 + slice.length)}/${allLines.length})`;
  return (header + "\n" + slice.join("\n")).slice(0, 51200);
}

function globTool(rootReal, args, allowExternal = false) {
  const pattern = String(args?.pattern || "");
  if (!pattern) throw new Error("Thiếu pattern để tìm file");
  const limit = Math.min(500, Math.max(1, Math.floor(Number(args?.limit) || 100)));
  const hidden = args?.hidden === true || args?.hidden === "true";
  const { abs: startAbs } = resolveReadPath(rootReal, args?.path || ".", allowExternal);
  let files;
  try { files = fs.statSync(startAbs).isDirectory() ? collectFiles(startAbs, hidden) : [startAbs]; }
  catch { files = []; }
  const matches = [];
  for (const full of files) {
    const rel = path.relative(rootReal, full);
    if (matchGlob(rel, pattern, hidden)) matches.push(rel);
    if (matches.length >= limit) break;
  }
  return matches.length ? matches.join("\n") : "Không tìm thấy file nào khớp mẫu.";
}

function grepTool(rootReal, args, allowExternal = false) {
  const pattern = String(args?.pattern || "");
  if (!pattern) throw new Error("Thiếu pattern để tìm kiếm");
  const literal = args?.literal === true || args?.literal === "true";
  const caseSensitive = args?.caseSensitive === true || args?.caseSensitive === "true";
  const limit = Math.min(500, Math.max(1, Math.floor(Number(args?.limit) || 100)));
  let re;
  try { re = new RegExp(literal ? pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") : pattern, caseSensitive ? "" : "i"); }
  catch (e) { throw new Error(`Regex không hợp lệ: ${e.message}`); }
  const include = args?.include ? String(args.include) : null;
  const { abs: startAbs } = resolveReadPath(rootReal, args?.path || ".", allowExternal);
  let files;
  try { files = fs.statSync(startAbs).isDirectory() ? collectFiles(startAbs) : [startAbs]; }
  catch { files = []; }
  const results = [];
  for (const full of files) {
    if (results.length >= limit) break;
    const rel = path.relative(rootReal, full);
    if (include && !matchGlob(rel, include, true)) continue;
    let stat;
    try { stat = fs.statSync(full); } catch { continue; }
    if (stat.size > 512 * 1024) continue;
    let content;
    try { content = fs.readFileSync(full, "utf8"); } catch { continue; }
    if (content.includes("\0")) continue; // bỏ file nhị phân
    const lines = content.split("\n");
    for (let i = 0; i < lines.length && results.length < limit; i++)
      if (re.test(lines[i])) results.push(`${rel}:${i + 1}: ${lines[i].trim().slice(0, 200)}`);
  }
  return results.length ? results.join("\n") : "Không tìm thấy kết quả phù hợp.";
}

/* Diff thống nhất bằng thư viện diff (structuredPatch + formatPatch, cùng
   cách OpenCode làm trong file-diff) cho mọi sửa nhỏ lẫn lớn; hỏng thì quay
   về thuật toán prefix/suffix tự viết như trước. */
function makeUnifiedDiffFallback(oldText, newText, rel) {
  const a = String(oldText).split("\n"), b = String(newText).split("\n");
  let pre = 0;
  while (pre < a.length && pre < b.length && a[pre] === b[pre]) pre++;
  let suf = 0;
  while (suf < (a.length - pre) && suf < (b.length - pre) && a[a.length - 1 - suf] === b[b.length - 1 - suf]) suf++;
  const ctxBefore = a.slice(Math.max(0, pre - 3), pre).map((l) => " " + l);
  const removed = a.slice(pre, a.length - suf).map((l) => "-" + l);
  const added = b.slice(pre, b.length - suf).map((l) => "+" + l);
  const ctxAfter = a.slice(a.length - suf, a.length - suf + 3).map((l) => " " + l);
  return [`--- a/${rel}`, `+++ b/${rel}`, ...ctxBefore, ...removed, ...added, ...ctxAfter].join("\n").slice(0, 12000);
}

function makeUnifiedDiff(oldText, newText, rel) {
  const before = String(oldText ?? "");
  const after = String(newText ?? "");
  if (before === after) return `--- a/${rel}\n+++ b/${rel}`;
  try {
    return formatPatch(structuredPatch(rel, rel, before, after)).slice(0, 12000);
  } catch {
    return makeUnifiedDiffFallback(before, after, rel);
  }
}

function previewEdit(rootReal, toolName, args) {
  if (toolName === "edit") {
    const { abs, rel } = resolveInWorkspace(rootReal, args.path);
    if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) throw new Error(`File không tồn tại: ${args.path}`);
    const oldContent = fs.readFileSync(abs, "utf8");
    const oldText = String(args.oldText ?? "");
    if (!oldText) throw new Error("Thiếu oldText để thay thế");
    const count = oldContent.split(oldText).length - 1;
    if (count === 0) throw new Error("oldText không tìm thấy trong file (nội dung có thể đã khác khi bạn đọc trước đó)");
    const replaceAll = args?.replaceAll === true || args?.replaceAll === "true";
    if (count > 1 && !replaceAll) throw new Error(`oldText xuất hiện ${count} lần — cần đoạn khớp duy nhất hơn (hoặc đặt replaceAll=true)`);
    const newContent = replaceAll ? oldContent.split(oldText).join(String(args.newText ?? "")) : oldContent.replace(oldText, String(args.newText ?? ""));
    return { absPath: abs, rel, newContent, diff: makeUnifiedDiff(oldContent, newContent, rel) };
  }
  // write
  const { abs, rel } = resolveInWorkspace(rootReal, args.path);
  const exists = fs.existsSync(abs);
  const oldContent = exists && fs.statSync(abs).isFile() ? fs.readFileSync(abs, "utf8") : "";
  const newContent = String(args.content ?? "");
  return { absPath: abs, rel, newContent, diff: makeUnifiedDiff(oldContent, newContent, rel) };
}

function executeEdit(preview) {
  fs.mkdirSync(path.dirname(preview.absPath), { recursive: true });
  fs.writeFileSync(preview.absPath, preview.newContent, "utf8");
  return `Đã ghi ${preview.rel} (${Buffer.byteLength(preview.newContent, "utf8")} bytes).`;
}


/* ===== patch: vá nhiều file trong một lần gọi =====
   Định dạng:
   *** Begin Patch
   *** Add File: <đường dẫn>
   +dòng mới
   *** Update File: <đường dẫn>
   @@
    dòng ngữ cảnh
   -dòng bị xoá
   +dòng được thêm
   *** Delete File: <đường dẫn>
   *** End Patch */
function parsePatch(patchText) {
  const lines = String(patchText || "").split("\n");
  const files = [];
  let current = null;
  let started = false;
  for (const line of lines) {
    const head = line.match(/^\*\*\* (Add|Update|Delete) File:\s*(.+?)\s*$/);
    if (/^\*\*\* Begin Patch\s*$/.test(line)) { started = true; continue; }
    if (/^\*\*\* End Patch\s*$/.test(line)) break;
    if (head) {
      current = { kind: head[1].toLowerCase(), path: head[2].trim(), lines: [] };
      files.push(current);
      continue;
    }
    if (!started || !current) continue;
    if (/^@@/.test(line)) continue;
    if (current.kind === "add") {
      current.lines.push({ type: "+", text: line.startsWith("+") ? line.slice(1) : line });
    } else if (current.kind === "update") {
      if (line.startsWith("-")) current.lines.push({ type: "-", text: line.slice(1) });
      else if (line.startsWith("+")) current.lines.push({ type: "+", text: line.slice(1) });
      else if (line.startsWith(" ")) current.lines.push({ type: " ", text: line.slice(1) });
      else if (line === "") current.lines.push({ type: " ", text: "" });
    }
  }
  return files.filter((f) => f.path && (f.kind === "delete" || f.lines.length));
}

function applyUpdateToContent(oldContent, fileEntry) {
  let content = oldContent;
  // Gom các hunk: tách theo ranh giới context/removed/added liên tục — áp lần lượt từng khối khớp.
  const blocks = [];
  let cur = null;
  const flush = () => { if (cur && (cur.oldLines.length || cur.newLines.length)) blocks.push(cur); cur = null; };
  for (const ln of fileEntry.lines) {
    if (!cur) cur = { oldLines: [], newLines: [] };
    if (ln.type === " ") { cur.oldLines.push(ln.text); cur.newLines.push(ln.text); }
    else if (ln.type === "-") cur.oldLines.push(ln.text);
    else if (ln.type === "+") cur.newLines.push(ln.text);
  }
  flush();
  for (const b of blocks) {
    const oldBlock = b.oldLines.join("\n");
    const idx = content.indexOf(oldBlock);
    if (idx === -1) throw new Error(`Không khớp được đoạn vá trong ${fileEntry.path} (nội dung file có thể đã khác)`);
    if (content.indexOf(oldBlock, idx + 1) !== -1 && b.oldLines.some((x) => x.trim()))
      throw new Error(`Đoạn vá khớp nhiều vị trí trong ${fileEntry.path} — hãy thêm dòng ngữ cảnh cho duy nhất`);
    content = content.slice(0, idx) + b.newLines.join("\n") + content.slice(idx + oldBlock.length);
  }
  return content;
}

function previewPatch(rootReal, patchText) {
  const entries = parsePatch(patchText);
  if (!entries.length) throw new Error("Patch rỗng hoặc không đúng định dạng (cần *** Begin Patch ... *** End Patch)");
  const files = [];
  const diffs = [];
  for (const entry of entries) {
    const { abs, rel } = resolveInWorkspace(rootReal, entry.path);
    const exists = fs.existsSync(abs) && fs.statSync(abs).isFile();
    if (entry.kind === "add") {
      if (exists) throw new Error(`File đã tồn tại, không dùng Add được: ${rel}`);
      const after = entry.lines.map((l) => l.text).join("\n") + (entry.lines.length ? "\n" : "");
      files.push({ absPath: abs, rel, kind: "add", before: null, after });
      diffs.push(makeUnifiedDiff("", after, rel));
    } else if (entry.kind === "delete") {
      if (!exists) throw new Error(`File không tồn tại để xoá: ${rel}`);
      const before = fs.readFileSync(abs, "utf8");
      files.push({ absPath: abs, rel, kind: "delete", before, after: null });
      diffs.push(makeUnifiedDiff(before, "", rel));
    } else {
      if (!exists) throw new Error(`File không tồn tại để sửa: ${rel}`);
      const before = fs.readFileSync(abs, "utf8");
      const after = applyUpdateToContent(before, { ...entry, path: rel });
      files.push({ absPath: abs, rel, kind: "update", before, after });
      diffs.push(makeUnifiedDiff(before, after, rel));
    }
  }
  return { files, diff: diffs.join("\n\n").slice(0, 30000) };
}

function executePatch(preview) {
  const done = [];
  for (const f of preview.files) {
    if (f.kind === "delete") {
      fs.rmSync(f.absPath, { force: true });
      done.push(`Đã xoá ${f.rel}`);
    } else {
      fs.mkdirSync(path.dirname(f.absPath), { recursive: true });
      fs.writeFileSync(f.absPath, f.after, "utf8");
      done.push(`Đã ghi ${f.rel} (${Buffer.byteLength(f.after, "utf8")} bytes)`);
    }
  }
  return done.join("\n");
}

/* Chạy lệnh không qua shell (execFile): workdir phải nằm trong workspace, timeout tuỳ chỉnh (mặc định 120s, trần 600s), output cắt đuôi. */
/* Nạp node-pty lười (cùng thư viện OpenCode dùng) và dùng ngay khi nạp được;
   trên đĩa FUSE của điện thoại, addon native không nạp được nên sẽ tự rơi
   xuống script — cả hai đều là PTY thật. */
let nodePtyPromise = null;
let nodePtyLoaded = null;
function loadNodePty() {
  if (!nodePtyPromise) {
    nodePtyPromise = import("@lydell/node-pty")
      .then((m) => { nodePtyLoaded = m?.default || m; return nodePtyLoaded; })
      .catch(() => { nodePtyLoaded = null; return null; });
  }
  return nodePtyPromise;
}
loadNodePty();

/* Khởi tạo một tiến trình có quản lý: trả về {write, kill, done}.
   Thứ tự ưu tiên PTY: node-pty -> script -> (không PTY) spawn trực tiếp. */
function spawnManaged({ argv, cwd, env, timeoutMs, usePty, onData }) {
  let resolveDone;
  const done = new Promise((res) => { resolveDone = res; });
  let settled = false;
  let timer = null;
  let handle = null;
  const finish = (code, signal) => {
    if (settled) return;
    settled = true;
    if (timer) clearTimeout(timer);
    resolveDone({ code, signal: signal || null });
  };
  const armTimer = () => {
    timer = setTimeout(() => { try { handle?.kill("SIGKILL"); } catch {} }, timeoutMs);
    timer.unref?.();
  };
  const fromChild = (child) => {
    armTimer();
    child.stdout?.on("data", onData);
    child.stderr?.on("data", onData);
    child.on("error", (e) => { onData(`Lỗi chạy lệnh: ${e.message}`); finish(1, null); });
    child.on("close", (code, signal) => finish(code, signal));
    return {
      write: (d) => { try { child.stdin?.write(d); } catch {} },
      kill: (s) => { try { child.kill(s); } catch {} },
      done,
    };
  };
  if (usePty && nodePtyLoaded?.spawn) {
    try {
      const proc = nodePtyLoaded.spawn(argv[0], argv.slice(1), { name: "xterm-256color", cols: 120, rows: 30, cwd, env });
      armTimer();
      proc.onData(onData);
      proc.onExit((e) => finish(e.exitCode, e.signal || null));
      handle = {
        write: (d) => { try { proc.write(d); } catch {} },
        kill: (s) => { try { proc.kill(s); } catch {} },
      };
      return { ...handle, done };
    } catch { /* rơi xuống script bên dưới */ }
  }
  if (usePty && SCRIPT_BIN) {
    handle = fromChild(spawn(SCRIPT_BIN, ["-qec", shellJoin(argv), "/dev/null"], { cwd, env, timeout: timeoutMs, maxBuffer: 1024 * 1024 }));
    return handle;
  }
  handle = fromChild(spawn(argv[0], argv.slice(1), { cwd, env, timeout: timeoutMs, maxBuffer: 1024 * 1024 }));
  return handle;
}

async function runCommand(rootReal, args) {
  let cwd = rootReal;
  try { cwd = resolveInWorkspace(rootReal, args?.workdir || ".").abs; }
  catch (e) { return Promise.resolve(`Lỗi: ${e.message}`); }
  const timeoutMs = Math.min(600000, Math.max(1000, Math.floor(Number(args?.timeout) || 120000)));
  let argv;
  if (Array.isArray(args?.args) && args.args.length)
    argv = [String(args.command), ...args.args.map(String)];
  else {
    const raw = String(args?.command || "");
    argv = [];
    const tokenRe = /"([^"]*)"|'([^']*)'|(\S+)/g;
    let m;
    while ((m = tokenRe.exec(raw))) argv.push(m[1] ?? m[2] ?? m[3]);
  }
  if (!argv.length) return "Lỗi: thiếu lệnh.";
  const env = { PATH: process.env.PATH || "", NODE_NO_WARNINGS: "1" };
  const usePty = usePtyFor(args);
  if (usePty) env.TERM = "xterm-256color";
  let out = "";
  const proc = spawnManaged({ argv, cwd, env, timeoutMs, usePty, onData: (d) => { out += d; } });
  const { code, signal } = await proc.done;
  const cleaned = usePty ? stripAnsi(out) : out;
  const tail = cleaned.slice(-8000);
  return `exit code: ${code}${signal ? ` (signal ${signal})` : ""}\n${tail}`.trim();
}

async function executeReadTool(toolName, args, rootReal, options = {}) {
  const allowExternal = !!options.allowExternal;
  switch (toolName) {
    case "read": return readTool(rootReal, args, allowExternal);
    case "glob": return globTool(rootReal, args, allowExternal);
    case "grep": return grepTool(rootReal, args, allowExternal);
    default: throw new Error(`Công cụ đọc không hỗ trợ: ${toolName}`);
  }
}

/* ===== git worktree trong workspace ===== */
function runGit(cwd, gitArgs) {
  return new Promise((resolve) => {
    execFile("git", gitArgs, { cwd, env: { PATH: process.env.PATH || "" }, timeout: 120000, maxBuffer: 1024 * 1024 },
      (err, stdout, stderr) => {
        if (err) resolve({ ok: false, output: String(stderr || stdout || err.message).slice(-4000) });
        else resolve({ ok: true, output: String(stdout || "").slice(-8000) });
      });
  });
}
function findGitRepoRoot(rootReal) {
  let cur = rootReal;
  while (true) {
    if (fs.existsSync(path.join(cur, ".git"))) return cur;
    const parent = path.dirname(cur);
    if (parent === cur) return null;
    cur = parent;
  }
}
function validateWorktreeName(name) {
  const n = String(name || "").trim();
  if (!/^[A-Za-z0-9._-]+$/.test(n) || n.includes("..") || n === "." || n === "..")
    throw new Error("Tên worktree không hợp lệ (chỉ gồm chữ, số, dấu . _ -)");
  return n;
}
async function worktreeCreate(rootReal, args) {
  const name = validateWorktreeName(args?.name);
  const repo = findGitRepoRoot(rootReal);
  if (!repo) throw new Error("Workspace không nằm trong một git repo nên không tạo được worktree");
  const { abs } = resolveInWorkspace(rootReal, `.worktrees/${name}`);
  if (fs.existsSync(abs)) throw new Error(`Worktree đã tồn tại: ${name}`);
  fs.mkdirSync(path.join(rootReal, ".worktrees"), { recursive: true });
  const r = await runGit(repo, ["worktree", "add", abs, "HEAD"]);
  if (!r.ok) throw new Error(`Tạo worktree thất bại: ${r.output.trim().slice(0, 300)}`);
  return `Đã tạo worktree "${name}" tại .worktrees/${name}.`;
}
async function worktreeList(rootReal) {
  const repo = findGitRepoRoot(rootReal);
  if (!repo) throw new Error("Workspace không nằm trong một git repo");
  const r = await runGit(repo, ["worktree", "list", "--porcelain"]);
  if (!r.ok) throw new Error(`Liệt kê worktree thất bại: ${r.output.trim().slice(0, 300)}`);
  const blocks = r.output.split(/\n\n+/).map((b) => b.trim()).filter(Boolean);
  if (!blocks.length) return "Chưa có worktree nào.";
  return blocks.map((b) => {
    const lines = b.split("\n");
    const wtLine = lines.find((l) => l.startsWith("worktree "))?.slice(9) || "";
    const head = lines.find((l) => l.startsWith("HEAD "))?.slice(5) || "";
    const branch = lines.find((l) => l.startsWith("branch "))?.slice(7) || "";
    let rel = wtLine;
    try { rel = path.relative(rootReal, wtLine) || wtLine; } catch {}
    return `- ${rel}${branch ? ` (${branch})` : ""}${head ? ` @ ${head.slice(0, 12)}` : ""}`;
  }).join("\n");
}
async function worktreeRemove(rootReal, args) {
  const name = validateWorktreeName(args?.name);
  const repo = findGitRepoRoot(rootReal);
  if (!repo) throw new Error("Workspace không nằm trong một git repo");
  const { abs } = resolveInWorkspace(rootReal, `.worktrees/${name}`);
  if (!fs.existsSync(abs)) throw new Error(`Không tìm thấy worktree: ${name}`);
  const gitArgs = ["worktree", "remove"];
  if (args?.force === true || args?.force === "true") gitArgs.push("--force");
  const r = await runGit(repo, [...gitArgs, abs]);
  if (!r.ok) throw new Error(`Xoá worktree thất bại (có thay đổi chưa commit thì cần duyệt xoá bắt buộc): ${r.output.trim().slice(0, 300)}`);
  return `Đã xoá worktree "${name}".`;
}

export {
  resolveInWorkspace, resolveReadPath, listDir, readFile,
  readTool, globTool, grepTool, globToRegExp, previewEdit, executeEdit, runCommand, executeReadTool,
  parsePatch, previewPatch, executePatch, extractPdfText, makeUnifiedDiff,
  findGitRepoRoot, worktreeCreate, worktreeList, worktreeRemove,
  SCRIPT_BIN, shellJoin, stripAnsi, usePtyFor, spawnManaged, extractPdfTextLegacy,
};
