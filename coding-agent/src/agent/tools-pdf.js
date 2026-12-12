"use strict";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
const __dirname = path.dirname(fileURLToPath(import.meta.url));
/* Trích lớp chữ của PDF bằng cách giải nén các stream FlateDecode và gom
   toán tử hiển thị chữ Tj/TJ — đủ dùng cho PDF văn bản thông thường. */
export function pdfUnescape(s) {
  return String(s)
    .replace(/\\n/g, "\n").replace(/\\r/g, " ")
    .replace(/\\\((.)/g, "$1").replace(/\\\)/g, ")").replace(/\\\\/g, "\\");
}
export function extractPdfTextLegacy(buffer) {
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
export async function extractPdfText(buffer) {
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
