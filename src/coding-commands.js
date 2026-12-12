import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import matter from "gray-matter";
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.join(__dirname, "..");
/* Duyệt cho khối shell `` !`lệnh` `` trong lệnh tuỳ chỉnh: quyết định được lưu tạm ở đây,
   lượt gọi thứ hai (kèm approvalId) mới thực sự chạy lệnh — không giữ HTTP request mở chờ. */
export const shellApprovals = new Map();
export function resolveCodingWorkspace(wsInputRaw) {
  const input = String(wsInputRaw || "workspace/sample-app");
  const candidates = path.isAbsolute(input) ? [input]
    : [path.join(ROOT_DIR, "coding-agent", input), path.join(ROOT_DIR, input)];
  const found = candidates.find((p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } });
  return found ? fs.realpathSync(found) : null;
}
export function parseCodingCommandFile(text, name) {
  let data = {};
  let body = String(text || "");
  try {
    const parsed = matter(String(text || ""));
    data = parsed.data || {};
    body = parsed.content || "";
  } catch {
    data = {};
    body = String(text || "");
  }
  const str = (v) => (typeof v === "string" ? v.trim() : "");
  return {
    name,
    description: str(data.description),
    agent: str(data.agent),
    model: str(data.model),
    subagent: data.subagent === true || data.subagent === "true",
    template: String(body || "").trim(),
  };
}
export function discoverCodingCommands(workspaceRoot) {
  const byName = new Map();
  const sources = [
    path.join(workspaceRoot, ".coding-agent", "commands"),
    path.join(workspaceRoot, ".opencode", "commands"),
    path.join(ROOT_DIR, "coding-agent", "commands"),
  ];
  for (const dir of sources) {
    const walk = (d, prefix) => {
      let entries = [];
      try { entries = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
      for (const e of entries) {
        const full = path.join(d, e.name);
        if (e.isDirectory()) walk(full, prefix ? prefix + "/" + e.name : e.name);
        else if (e.isFile() && e.name.endsWith(".md")) {
          const name = prefix ? prefix + "/" + e.name.slice(0, -3) : e.name.slice(0, -3);
          if (byName.has(name)) continue; // nguồn trước thắng (workspace > toàn cục)
          try { byName.set(name, parseCodingCommandFile(fs.readFileSync(full, "utf8"), name)); } catch {}
        }
      }
    };
    walk(dir, "");
  }
  return [...byName.values()];
}
