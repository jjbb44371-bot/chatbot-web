// Quét thư mục public/ thành danh mục file để bảng xem trước hiển thị.
import fs from "node:fs";
import path from "node:path";
import { mimeFor, isPreviewable } from "./mime.mjs";

export function titleFor(fileName) {
  const base = fileName.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim();
  return base ? base.charAt(0).toUpperCase() + base.slice(1) : fileName;
}

export function listPublicFiles(publicDir) {
  const root = path.resolve(publicDir);
  const out = [];

  function walk(dir) {
    const entries = fs.readdirSync(dir, { withFileTypes: true })
      .sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile()) {
        const rel = path.relative(root, full).split(path.sep).join("/");
        const stat = fs.statSync(full);
        out.push({
          path: `/${rel}`,
          name: entry.name,
          title: titleFor(entry.name),
          size: stat.size,
          type: mimeFor(entry.name),
          previewable: isPreviewable(entry.name),
        });
      }
    }
  }

  if (fs.existsSync(root)) walk(root);
  out.sort((a, b) => a.path.localeCompare(b.path));
  return out;
}

export function buildCatalog(publicDir) {
  const files = listPublicFiles(publicDir);
  return { total: files.length, totalBytes: files.reduce((s, f) => s + f.size, 0), files };
}
