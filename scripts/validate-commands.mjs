#!/usr/bin/env node
/**
 * validate-commands.mjs — Kiểm tra mọi lệnh tuỳ chỉnh trong coding-agent/commands/*.md.
 *
 * Cách dùng:
 *   node scripts/validate-commands.mjs [thư-mục-commands]
 * Mặc định thư mục là <gốc dự án>/coding-agent/commands.
 *
 * Lỗi (khiến mã thoát = 1):
 *   - không parse được frontmatter YAML (dùng gray-matter)
 *   - thiếu `description` hoặc mô tả rỗng
 *   - thân lệnh rỗng sau frontmatter
 * Cảnh báo (không đổi mã thoát):
 *   - trường `agent` có giá trị lạ ngoài tập đã biết (plan/build/explore/general/code/review/test)
 *   - thân lệnh không chứa $ARGUMENTS (lệnh không nhận đối số người dùng truyền vào)
 * Mã thoát: 0 nếu không có lỗi, 1 nếu có lỗi, 2 nếu tham số/thư mục sai.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import matter from "gray-matter";

const argv = process.argv.slice(2);
if (argv.includes("--help") || argv.includes("-h")) {
  console.log("validate-commands.mjs [thư-mục-commands] — kiểm tra mọi lệnh *.md bằng gray-matter.");
  process.exit(0);
}
const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const commandsDir = argv[0]
  ? path.resolve(argv[0])
  : path.join(projectRoot, "coding-agent", "commands");

if (!fs.existsSync(commandsDir) || !fs.statSync(commandsDir).isDirectory()) {
  console.error(`Thư mục commands không tồn tại: ${commandsDir}`);
  process.exit(2);
}

const KNOWN_AGENTS = new Set(["plan", "build", "explore", "general", "code", "review", "test", "design"]);
const files = fs.readdirSync(commandsDir)
  .filter((name) => name.endsWith(".md"))
  .sort()
  .map((name) => path.join(commandsDir, name));

let errors = 0;
let warnings = 0;
for (const file of files) {
  const label = path.basename(file);
  const rel = path.relative(projectRoot, file);
  const problems = [];
  const notes = [];
  let parsed;
  try {
    parsed = matter(fs.readFileSync(file, "utf8"));
  } catch (err) {
    console.log(`LỖI ${rel}: không parse được frontmatter (${err.message})`);
    errors++;
    continue;
  }
  const { data, content } = parsed;
  if (typeof data.description !== "string" || !data.description.trim()) {
    problems.push("thiếu description");
  }
  if (!content || !content.trim()) problems.push("thân lệnh rỗng");
  if (data.agent !== undefined) {
    const agent = String(data.agent).trim();
    if (!KNOWN_AGENTS.has(agent)) notes.push(`agent "${agent}" ngoài tập đã biết`);
  }
  if (content && !content.includes("$ARGUMENTS") && !/\$\d/.test(content)) {
    notes.push("thân lệnh không chứa $ARGUMENTS hay $1…");
  }

  if (problems.length) {
    errors++;
    console.log(`LỖI ${rel}: ${problems.join("; ")}`);
  } else {
    console.log(`ĐẠT ${label}${notes.length ? ` (cảnh báo: ${notes.join("; ")})` : ""}`);
  }
  warnings += notes.length;
}

console.log(`Tổng: ${files.length} lệnh | Lỗi: ${errors} | Cảnh báo: ${warnings}`);
process.exit(errors ? 1 : 0);
