"use strict";
import fs from "node:fs";
import path from "node:path";
import { resolveReadPath, listDir, IMAGE_MIME } from "./tools-core.js";
import { extractPdfText } from "./tools-pdf.js";
/* read thống nhất như OpenCode: path là thư mục -> liệt kê; là file -> đọc theo offset/limit.
   Trần mỗi lượt: 2000 dòng và 50KiB, mỗi dòng cắt ở 2000 ký tự. */
export async function readTool(rootReal, args, allowExternal = false) {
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
