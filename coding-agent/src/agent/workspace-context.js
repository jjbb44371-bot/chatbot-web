"use strict";
import fs from "node:fs";
import path from "node:path";
import * as skillsMod from "../services/skills.js";
export function buildWorkspaceContext(rootReal) {
  const lines = [`Workspace: ${rootReal}`];
  // Cây thư mục 2 cấp đầu (bỏ thư mục nặng)
  const SKIP = new Set(["node_modules", ".git", "data", "dist", "build", ".next"]);
  const tree = [];
  const walk = (dir, relPrefix, depth) => {
    if (depth > 2 || tree.length >= 200) return;
    let entries = [];
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    entries.sort((a, b) => (a.isDirectory() === b.isDirectory() ? a.name.localeCompare(b.name) : a.isDirectory() ? -1 : 1));
    for (const e of entries) {
      if (SKIP.has(e.name)) continue;
      const rel = relPrefix ? `${relPrefix}/${e.name}` : e.name;
      tree.push(e.isDirectory() ? `${rel}/` : rel);
      if (tree.length >= 200) return;
      if (e.isDirectory()) walk(path.join(dir, e.name), rel, depth + 1);
    }
  };
  walk(rootReal, "", 0);
  if (tree.length) lines.push("\nCấu trúc workspace (2 cấp đầu):\n" + tree.join("\n"));
  // AGENTS.md của dự án đích
  try {
    const agentsPath = path.join(rootReal, "AGENTS.md");
    if (fs.existsSync(agentsPath)) {
      const txt = fs.readFileSync(agentsPath, "utf8").slice(0, 4000);
      if (txt.trim()) lines.push(`\nHướng dẫn dự án trong AGENTS.md của workspace:\n${txt}`);
    }
  } catch {}
  // Scripts có sẵn trong package.json
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(rootReal, "package.json"), "utf8"));
    const scripts = Object.keys(pkg.scripts || {});
    if (scripts.length) lines.push(`\nScripts npm có sẵn: ${scripts.join(", ")}`);
  } catch {}
  try {
    const skills = skillsMod.advertisedSkills(skillsMod.discoverSkills(rootReal));
    if (skills.length)
      lines.push("\nSkills sẵn có (dùng công cụ skill với id tương ứng để nạp hướng dẫn khi phù hợp):\n" +
        skills.map((s) => `- ${s.id}${s.name && s.name !== s.id ? ` (${s.name})` : ""}: ${s.description}`).join("\n"));
  } catch {}
  return lines.join("\n");
}

