"use strict";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
const __dirname = path.dirname(fileURLToPath(import.meta.url));
import path from "node:path";
import crypto from "node:crypto";
import zlib from "node:zlib";

const UPLOADS_DIR = path.join(__dirname, "..", "..", "data", "uploads");

/* ===== Xử lý file đính kèm (ảnh / PDF / tài liệu text) =====
   Ảnh -> image_url cho model thị giác; PDF -> trích xuất chữ; text -> đưa vào ngữ cảnh.
   File gốc được lưu vào data/uploads (chỉ khi người dùng đã đăng nhập). */
const MIME_EXT = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif", "application/pdf": "pdf" };
function sanitizeFilename(name) {
  return path.basename(String(name || "file")).replace(/[^\w.\- ]+/g, "_").slice(0, 120) || "file";
}
function unescapePdfString(s) {
  const map = { n: "\n", r: "\r", t: "\t", b: "\b", f: "\f", "(": "(", ")": ")", "\\": "\\" };
  return s
    .replace(/\\([0-7]{1,3})/g, (_, o) => String.fromCharCode(parseInt(o, 8)))
    .replace(/\\(.)/g, (m, c) => (c in map ? map[c] : m));
}
/* Trích xuất chữ từ PDF đơn giản: giải nén các stream FlateDecode rồi lấy các chuỗi (...) Tj / [...] TJ.
   Đủ dùng với đa số PDF có lớp chữ; PDF dạng ảnh quét sẽ trả về rỗng. */
function extractPdfText(buffer) {
  try {
    const texts = [];
    const latin = buffer.toString("latin1");
    const streamRe = /stream\r?\n([\s\S]*?)endstream/g;
    let m;
    while ((m = streamRe.exec(latin))) {
      let data = Buffer.from(m[1], "latin1");
      try { data = zlib.inflateSync(data); } catch {}
      const s = data.toString("latin1");
      const re2 = /\((?:\\.|[^()\\])*\)\s*(?:Tj|'|")|\[(?:[^\]])*\]\s*TJ/g;
      let mm;
      while ((mm = re2.exec(s))) {
        const parts = mm[0].match(/\((?:\\.|[^()\\])*\)/g) || [];
        const t = parts.map((p) => unescapePdfString(p.slice(1, -1))).join("");
        if (t.trim()) texts.push(t);
      }
    }
    return texts.join("\n").replace(/[ \t]{2,}/g, " ").slice(0, 60000);
  } catch { return ""; }
}
/* Xử lý attachments từ trình duyệt gửi lên:
   - ảnh  -> lưu file gốc + tạo phần tử image_url cho model thị giác
   - PDF  -> lưu file gốc + trích xuất chữ đưa vào ngữ cảnh
   - text -> lưu nội dung + đưa chữ vào ngữ cảnh */
function processAttachments(raw, store = true) {
  const out = { docText: "", images: [], saved: [] };
  if (!Array.isArray(raw)) return out;
  if (store) fs.mkdirSync(UPLOADS_DIR, { recursive: true }); // khách vãng lai: xử lý trong bộ nhớ, không ghi file
  for (const a of raw.slice(0, 5)) {
    try {
      const filename = sanitizeFilename(a.name);
      const mime = String(a.type || "").slice(0, 100);
      const kind = ["image", "pdf", "text"].includes(a.kind) ? a.kind : "text";
      let buffer = null;
      if (kind === "image") {
        const dataUrl = String(a.dataUrl || "");
        if (!dataUrl.startsWith("data:image/") || dataUrl.length > 15 * 1024 * 1024) continue;
        buffer = Buffer.from(dataUrl.split(",")[1] || "", "base64");
        out.images.push({ type: "image_url", image_url: { url: dataUrl } });
      } else if (kind === "pdf") {
        const b64 = String(a.dataBase64 || "");
        if (!b64 || b64.length > 15 * 1024 * 1024) continue;
        buffer = Buffer.from(b64, "base64");
        const txt = extractPdfText(buffer);
        out.docText += `\n\n--- Tài liệu đính kèm: ${filename} (PDF) ---\n${txt || "(Không trích xuất được chữ từ PDF này — có thể là PDF dạng ảnh quét)"}\n--- Hết tài liệu ${filename} ---`;
      } else {
        const txt = String(a.text || "").slice(0, 60000);
        buffer = Buffer.from(txt, "utf8");
        out.docText += `\n\n--- Tài liệu đính kèm: ${filename} ---\n${txt}\n--- Hết tài liệu ${filename} ---`;
      }
      if (buffer && store) {
        const ext = MIME_EXT[mime] || (path.extname(filename).slice(1) || "bin");
        const stored = `${crypto.randomUUID()}.${ext}`;
        fs.writeFileSync(path.join(UPLOADS_DIR, stored), buffer);
        out.saved.push({ filename, mime_type: mime, size_bytes: buffer.length, stored_path: stored, kind });
      } else if (buffer) {
        out.saved.push({ filename, mime_type: mime, size_bytes: buffer.length, stored_path: "", kind });
      }
    } catch {}
  }
  return out;
}

/* ================= Công cụ tìm kiếm web (agent loop phía máy chủ) =================
   Model tự quyết định gọi web_search khi cần dữ liệu mới/bên ngoài; máy chủ
   thực thi tìm kiếm (không cần API key: DuckDuckGo Lite, dự phòng Wikipedia),
   đưa kết quả quay lại cho model rồi mới trả lời. Lặp tối đa 3 vòng. */

export { processAttachments };
