#!/usr/bin/env node
/**
 * make-1x1-png.mjs — Tạo ảnh PNG 1x1 hợp lệ bằng zlib tự viết (tự tính CRC32 từng chunk).
 *
 * Cách dùng:
 *   node scripts/make-1x1-png.mjs <đường-dẫn-đích.png> [--color RRGGBB]
 *
 * Tham số:
 *   <đường-dẫn-đích.png>  file PNG sẽ ghi (bắt buộc gồm đuôi .png nếu muốn rõ ràng);
 *                         thư mục cha chưa có sẽ được tạo tự động.
 *   --color RRGGBB        màu pixel dạng hex 6 ký tự, ví dụ FF0000 (mặc định FFFFFF trắng).
 *   --help, -h            hiện hướng dẫn này.
 *
 * Cấu trúc file: chữ ký PNG + chunk IHDR (1x1, RGB 8-bit) + IDAT (zlib.deflate của
 * một scanline: byte lọc 0 + RGB) + IEND. Sau khi ghi, script đọc lại 8 byte đầu
 * để xác nhận chữ ký đúng.
 */
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

// Bảng CRC32 chuẩn PNG (đa thức 0xEDB88320), dựng lúc khởi động.
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([length, body, crc]);
}

const argv = process.argv.slice(2);
if (argv.includes("--help") || argv.includes("-h")) {
  console.log("make-1x1-png.mjs <đích.png> [--color RRGGBB] — PNG 1x1 tự viết bằng zlib + CRC32.");
  process.exit(0);
}
let dest = null;
let colorHex = "FFFFFF";
for (let i = 0; i < argv.length; i++) {
  const arg = argv[i];
  if (arg === "--color") colorHex = argv[++i] ?? colorHex;
  else if (arg.startsWith("--color=")) colorHex = arg.slice("--color=".length);
  else if (!arg.startsWith("-") && !dest) dest = arg;
  else {
    console.error(`Tham số không nhận dạng được: ${arg}`);
    process.exit(2);
  }
}
if (!dest) {
  console.error("Thiếu đường dẫn đích. Ví dụ: node scripts/make-1x1-png.mjs /tmp/opencode/mau-1x1.png --color FF0000");
  process.exit(2);
}
if (!/^[0-9a-fA-F]{6}$/.test(colorHex)) {
  console.error(`--color phải là mã hex 6 ký tự RRGGBB, nhận được: ${colorHex}`);
  process.exit(2);
}

const rgb = Buffer.from(colorHex, "hex");
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(1, 0); // width
ihdr.writeUInt32BE(1, 4); // height
ihdr[8] = 8; // bit depth
ihdr[9] = 2; // color type: RGB
ihdr[10] = 0; // compression
ihdr[11] = 0; // filter
ihdr[12] = 0; // interlace

const scanline = Buffer.concat([Buffer.from([0]), rgb]); // filter type 0 + 1 pixel
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk("IHDR", ihdr),
  chunk("IDAT", zlib.deflateSync(scanline)),
  chunk("IEND", Buffer.alloc(0)),
]);

const outPath = path.resolve(dest);
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, png);

const head = fs.readFileSync(outPath).subarray(0, 8);
const signatureOk = head.equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
console.log(`Đã ghi PNG 1x1 (${colorHex.toUpperCase()}): ${outPath} (${png.length} byte, chữ ký hợp lệ: ${signatureOk ? "có" : "KHÔNG"})`);
process.exit(signatureOk ? 0 : 1);
