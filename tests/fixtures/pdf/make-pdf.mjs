// Tạo file doc.pdf thật (PDF 1.4 tối giản, 1 trang, chữ Helvetica,
// content stream nén bằng zlib) tại cùng thư mục với script này.
// Chạy lại: node tests/fixtures/pdf/make-pdf.mjs
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const outPath = path.join(here, "doc.pdf");

const TOKEN = "PDF-FIXTURE-7391";
const lines = [
  `Tai lieu mau cho fixture - token ${TOKEN}`,
  "",
  "Dong thu hai: noi dung de kiem chung trich xuat chu tu PDF.",
  "Dong thu ba: file nay duoc tao bang script make-pdf.mjs.",
];
const content =
  "BT\n/F1 14 Tf\n56 750 Td\n" +
  lines.map((line, i) => `${i === 0 ? "" : "0 -22 Td\n"}(${line.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)")}) Tj\n`).join("") +
  "ET\n";
const compressed = zlib.deflateSync(Buffer.from(content, "latin1"));

const objects = [
  Buffer.from("<< /Type /Catalog /Pages 2 0 R >>", "latin1"),
  Buffer.from("<< /Type /Pages /Kids [3 0 R] /Count 1 >>", "latin1"),
  Buffer.from(
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R " +
    "/Resources << /Font << /F1 5 0 R >> >> >>",
    "latin1",
  ),
  Buffer.concat([
    Buffer.from(`<< /Length ${compressed.length} /Filter /FlateDecode >>\nstream\n`, "latin1"),
    compressed,
    Buffer.from("\nendstream", "latin1"),
  ]),
  Buffer.from("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>", "latin1"),
];

const parts = [Buffer.from("%PDF-1.4\n", "latin1")];
const offsets = [];
let offset = parts[0].length;
objects.forEach((body, i) => {
  offsets.push(offset);
  const head = Buffer.from(`${i + 1} 0 obj\n`, "latin1");
  const tail = Buffer.from("\nendobj\n", "latin1");
  parts.push(head, body, tail);
  offset += head.length + body.length + tail.length;
});

const xrefOffset = offset;
const xrefLines = [
  "xref",
  `0 ${objects.length + 1}`,
  "0000000000 65535 f ",
  ...offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n `),
  "trailer",
  `<< /Size ${objects.length + 1} /Root 1 0 R >>`,
  "startxref",
  String(xrefOffset),
  "%%EOF",
  "",
];
parts.push(Buffer.from(xrefLines.join("\n"), "latin1"));

fs.writeFileSync(outPath, Buffer.concat(parts));
console.log(`Đã tạo ${outPath} (${Buffer.concat(parts).length} bytes, token ${TOKEN})`);
