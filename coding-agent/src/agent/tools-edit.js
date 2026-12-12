"use strict";
import fs from "node:fs";
import path from "node:path";
import { resolveInWorkspace } from "./tools-core.js";
import { makeUnifiedDiff } from "./tools-diff.js";
export function previewEdit(rootReal, toolName, args) {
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

export function executeEdit(preview) {
  fs.mkdirSync(path.dirname(preview.absPath), { recursive: true });
  fs.writeFileSync(preview.absPath, preview.newContent, "utf8");
  return `Đã ghi ${preview.rel} (${Buffer.byteLength(preview.newContent, "utf8")} bytes).`;
}
