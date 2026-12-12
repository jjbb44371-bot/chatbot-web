"use strict";
import fs from "node:fs";
import path from "node:path";
import { resolveInWorkspace } from "./tools-core.js";
import { makeUnifiedDiff } from "./tools-diff.js";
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
export function parsePatch(patchText) {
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

export function applyUpdateToContent(oldContent, fileEntry) {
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

export function previewPatch(rootReal, patchText) {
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

export function executePatch(preview) {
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
