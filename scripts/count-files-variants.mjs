#!/usr/bin/env node
/**
 * count-files-variants.mjs — Đếm file/thư mục theo nhiều định nghĩa khác nhau.
 *
 * Cách dùng:
 *   node scripts/count-files-variants.mjs [thư-mục-gốc]
 * Mặc định gốc là thư mục cha của scripts/ (gốc dự án chatbot-web).
 *
 * Các định nghĩa được in ra để đối chiếu khi rà soát repo:
 *   1. "loai-tru-nang"  — bỏ node_modules, .git, data ở mọi cấp (định nghĩa chính)
 *   2. "ke-ca-data"     — bỏ node_modules, .git nhưng giữ data/ (dữ liệu runtime)
 *   3. "chi-ma"         — chỉ file mã/văn bản trong định nghĩa 1 theo đuôi mở rộng
 *   4. "git-theo-doi"   — đếm dòng của `git ls-files` (nếu có git), gồm file chưa track
 *                        nhưng tôn trọng .gitignore; không có git sẽ ghi "không áp dụng"
 *   5. "toan-bo"        — đếm mọi thứ kể cả node_modules; chỉ chạy khi có --include-all
 *                        vì quét node_modules trên máy yếu/FUSE rất chậm.
 *
 * Tham số:
 *   [thư-mục-gốc]  thư mục bắt đầu quét (mặc định: gốc dự án)
 *   --include-all  bật định nghĩa "toan-bo" (mặc định bỏ qua bước này)
 *   --help, -h     hiện hướng dẫn này
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const CODE_EXTS = new Set([
  ".js", ".mjs", ".cjs", ".ts", ".tsx", ".jsx", ".py", ".json", ".html", ".css",
  ".md", ".txt", ".yml", ".yaml", ".toml", ".sh",
]);

function parseArgs(argv) {
  if (argv.includes("--help") || argv.includes("-h")) {
    console.log("count-files-variants.mjs [thư-mục-gốc] [--include-all] — in số đếm theo nhiều định nghĩa.");
    process.exit(0);
  }
  const positional = argv.filter((a) => !a.startsWith("-"));
  const fallback = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  return {
    root: positional[0] ? path.resolve(positional[0]) : fallback,
    includeAll: argv.includes("--include-all"),
  };
}

function countVariant(root, skipDirs, { onlyCode = false } = {}) {
  let files = 0;
  let dirs = 0;
  const stack = [root];
  while (stack.length) {
    const dir = stack.pop();
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (entry.isDirectory()) {
        if (skipDirs.has(entry.name)) continue;
        dirs++;
        stack.push(path.join(dir, entry.name));
      } else if (entry.isFile()) {
        if (onlyCode && !CODE_EXTS.has(path.extname(entry.name).toLowerCase())) continue;
        files++;
      }
    }
  }
  return { files, dirs };
}

function countGitTracked(root) {
  const result = spawnSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], {
    cwd: root,
    encoding: "utf8",
    timeout: 30000,
  });
  if (result.error || result.status !== 0) return null;
  const lines = result.stdout.split(/\r?\n/).filter(Boolean);
  return lines.length;
}

const { root, includeAll } = parseArgs(process.argv.slice(2));
if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
  console.error(`Thư mục gốc không tồn tại: ${root}`);
  process.exit(1);
}

const variants = [
  ["loai-tru-nang (bỏ node_modules/.git/data)", countVariant(root, new Set(["node_modules", ".git", "data"]))],
  ["ke-ca-data (bỏ node_modules/.git)", countVariant(root, new Set(["node_modules", ".git"]))],
  ["chi-ma (định nghĩa 1 + chỉ đuôi mã/văn bản)", countVariant(root, new Set(["node_modules", ".git", "data"]), { onlyCode: true })],
];

console.log(`Gốc quét: ${root}`);
for (const [label, c] of variants) {
  console.log(`- ${label}: ${c.files} file, ${c.dirs} thư mục`);
}

const gitCount = countGitTracked(root);
console.log(`- git-theo-doi (git ls-files): ${gitCount === null ? "không áp dụng (không có git)" : `${gitCount} file`}`);

if (includeAll) {
  const all = countVariant(root, new Set());
  console.log(`- toan-bo (kể cả node_modules/.git): ${all.files} file, ${all.dirs} thư mục`);
} else {
  console.log("- toan-bo (kể cả node_modules/.git): bỏ qua mặc định — thêm --include-all để chạy (quét node_modules rất chậm trên máy yếu)");
}
