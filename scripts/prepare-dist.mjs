"use strict";
/* package.json gốc đặt "type": "module" cho lõi JavaScript cũ, trong khi
   Nest.js biên dịch TypeScript ra CommonJS. Ghi dist/package.json riêng
   để Node hiểu đúng định dạng của thư mục dist/. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
fs.mkdirSync(dist, { recursive: true });
fs.writeFileSync(path.join(dist, "package.json"), JSON.stringify({ type: "commonjs" }) + "\n");
