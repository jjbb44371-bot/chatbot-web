#!/usr/bin/env node
/**
 * make-fixture-pdf.mjs — Tạo file PDF tối thiểu có chữ để làm fixture (thư mục đích chỉ định).
 *
 * Cách dùng:
 *   node scripts/make-fixture-pdf.mjs <thư-mục-đích> [--name <tên-file.pdf>] [--text <chữ>]
 *
 * Tham số:
 *   <thư-mục-đích>  thư mục chứa file PDF đầu ra (chưa có sẽ được tạo); mặc định thư mục hiện tại.
 *   --name <tên>    tên file (mặc định fixture-text.pdf).
 *   --text <chữ>    dòng chữ in trong PDF, chỉ ASCII để bảng vị trí xref khớp byte
 *                    (mặc định "Fixture PDF - hello from make-fixture-pdf"); ký tự ngoài
 *                    ASCII sẽ bị thay bằng "?" và dấu ngoặc "\" được escape theo chuẩn PDF.
 *   --help, -h      hiện hướng dẫn này.
 *
 * File gồm 5 object: Catalog, Pages, Page, Font Helvetica và content stream có chữ.
 * Bảng xref tính theo byte offset thật khi dựng file. Sau khi ghi, script kiểm lại
 * header %PDF và trailer %%EOF.
 */
import fs from "node:fs";
import path from "node:path";

const argv = process.argv.slice(2);
if (argv.includes("--help") || argv.includes("-h")) {
  console.log("make-fixture-pdf.mjs [thư-mục-đích] [--name fixture-text.pdf] [--text <ASCII>]");
  process.exit(0);
}

let destDir = null;
let fileName = "fixture-text.pdf";
let text = "Fixture PDF - hello from make-fixture-pdf";
for (let i = 0; i < argv.length; i++) {
  const arg = argv[i];
  if (arg === "--name") fileName = argv[++i] ?? fileName;
  else if (arg.startsWith("--name=")) fileName = arg.slice("--name=".length);
  else if (arg === "--text") text = argv[++i] ?? text;
  else if (arg.startsWith("--text=")) text = arg.slice("--text=".length);
  else if (!arg.startsWith("-") && !destDir) destDir = arg;
  else {
    console.error(`Tham số không nhận dạng được: ${arg}`);
    process.exit(2);
  }
}
if (!fileName.toLowerCase().endsWith(".pdf")) fileName += ".pdf";

function sanitizePdfText(raw) {
  return String(raw)
    .replace(/[^\x20-\x7e]/g, "?")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

const shown = sanitizePdfText(text || "Fixture PDF");
const contentStream = `BT /F1 24 Tf 72 720 Td (${shown}) Tj ET`;
const objects = [
  "<< /Type /Catalog /Pages 2 0 R >>",
  "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
  "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
  "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  `<< /Length ${Buffer.byteLength(contentStream, "ascii")} >>\nstream\n${contentStream}\nendstream`,
];

// Toàn bộ nội dung là ASCII nên độ dài chuỗi == số byte, offset xref tính theo chuỗi là đúng.
let pdf = "%PDF-1.4\n";
const offsets = [];
objects.forEach((body, idx) => {
  offsets.push(pdf.length);
  pdf += `${idx + 1} 0 obj\n${body}\nendobj\n`;
});
const xrefStart = pdf.length;
pdf += `xref\n0 ${objects.length + 1}\n`;
pdf += "0000000000 65535 f \n";
for (const offset of offsets) pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;

const outDir = path.resolve(destDir || ".");
fs.mkdirSync(outDir, { recursive: true });
const outPath = path.join(outDir, fileName);
fs.writeFileSync(outPath, pdf, "ascii");

const written = fs.readFileSync(outPath, "utf8");
const ok = written.startsWith("%PDF-") && written.trimEnd().endsWith("%%EOF");
console.log(`Đã ghi PDF tối thiểu (${Buffer.byteLength(pdf, "ascii")} byte): ${outPath} (hợp lệ: ${ok ? "có" : "KHÔNG"})`);
process.exit(ok ? 0 : 1);
