#!/usr/bin/env node
/**
 * validate-skills.mjs — Kiểm tra tính hợp lệ của mọi SKILL.md trong coding-agent/skills (dùng gray-matter).
 *
 * Cách dùng:
 *   node scripts/validate-skills.mjs [thư-mục-skills]
 * Mặc định thư mục là <gốc dự án>/coding-agent/skills.
 *
 * Điều kiện lỗi (mỗi điều kiện in một dòng LỖI):
 *   - file không parse được frontmatter YAML
 *   - thiếu trường `name` hoặc `name` khác tên thư mục chứa file
 *   - thiếu `description` hoặc mô tả ngắn hơn 10 ký tự
 *   - thân bài viết (sau frontmatter) rỗng
 * Mã thoát: 0 nếu tất cả đạt, 1 nếu có file lỗi.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import matter from "gray-matter";

const argv = process.argv.slice(2);
if (argv.includes("--help") || argv.includes("-h")) {
  console.log("validate-skills.mjs [thư-mục-skills] — kiểm tra mọi SKILL.md bằng gray-matter.");
  process.exit(0);
}
const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const skillsDir = argv[0]
  ? path.resolve(argv[0])
  : path.join(projectRoot, "coding-agent", "skills");

if (!fs.existsSync(skillsDir) || !fs.statSync(skillsDir).isDirectory()) {
  console.error(`Thư mục skills không tồn tại: ${skillsDir}`);
  process.exit(1);
}

const files = [];
const stack = [skillsDir];
while (stack.length) {
  const dir = stack.pop();
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) stack.push(full);
    else if (entry.isFile() && entry.name === "SKILL.md") files.push(full);
  }
}
files.sort();

let failed = 0;
for (const file of files) {
  const rel = path.relative(projectRoot, file);
  const problems = [];
  let parsed;
  try {
    parsed = matter(fs.readFileSync(file, "utf8"));
  } catch (err) {
    console.log(`LỖI ${rel}: không parse được frontmatter (${err.message})`);
    failed++;
    continue;
  }
  const { data, content } = parsed;
  const dirName = path.basename(path.dirname(file));
  if (!data || typeof data.name !== "string" || !data.name.trim()) {
    problems.push("thiếu trường name");
  } else if (data.name.trim() !== dirName) {
    problems.push(`name "${data.name.trim()}" khác tên thư mục "${dirName}"`);
  }
  if (typeof data.description !== "string" || data.description.trim().length < 10) {
    problems.push("description thiếu hoặc ngắn hơn 10 ký tự");
  }
  if (!content || !content.trim()) problems.push("thân bài viết rỗng");
  if (problems.length) {
    failed++;
    console.log(`LỖI ${rel}: ${problems.join("; ")}`);
  } else {
    console.log(`ĐẠT ${rel}`);
  }
}

console.log(`Tổng: ${files.length} SKILL.md | Đạt: ${files.length - failed} | Lỗi: ${failed}`);
process.exit(failed ? 1 : 0);
