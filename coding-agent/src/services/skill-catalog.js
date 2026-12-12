"use strict";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { CATALOG_CACHE_DIR, CATALOG_FILE_CAP, CATALOG_ENTRIES_CAP } from "./skill-sources.js";
export function catalogCacheDirFor(url) {
  const hash = crypto.createHash("sha256").update(url).digest("hex").slice(0, 16);
  return path.join(CATALOG_CACHE_DIR, hash);
}

const catalogRefreshes = new Map();
export function isSafeCatalogPath(p) {
  const s = String(p || "");
  return s.length > 0 && !s.startsWith("/") && !s.includes("\\") && !s.split("/").includes("..");
}

export async function refreshCatalog(url) {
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

export function triggerCatalogRefresh(url) {
  if (catalogRefreshes.has(url)) return;
  const p = refreshCatalog(url).catch(() => {}).finally(() => catalogRefreshes.delete(url));
  catalogRefreshes.set(url, p);
}

