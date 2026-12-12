"use strict";
import { getConnectedEntries } from "./mcp-client.js";
let skillsClientClassPromise = null;
export function loadSkillsClientClass() {
  if (!skillsClientClassPromise) {
    skillsClientClassPromise = import("@modelcontextprotocol/client/ext/skills")
      .then((m) => m.SkillsClient)
      .catch((e) => { skillsClientClassPromise = null; throw e; });
  }
  return skillsClientClassPromise;
}
const mcpSkillListings = new Map(); // serverName -> {sc, skills:[{name,description,uri,entry}]}

export function sliceSkillBody(body) {
  const lines = String(body || "").split("\n");
  if (lines.length > 500) return lines.slice(0, 500).join("\n") + `\n\n[... Thân bài bị cắt ở 500 dòng đầu (tổng ${lines.length} dòng).]`;
  return String(body || "");
}

export async function listMcpSkills() {
  const SkillsClient = await loadSkillsClientClass().catch(() => null);
  if (!SkillsClient) return [];
  const entries = await getConnectedEntries();
  const out = [];
  for (const entry of entries) {
    const serverName = entry.cfg.name;
    try {
      const sc = new SkillsClient(entry.client);
      let mapped = [];
      if (sc.supported) {
        const listing = await sc.list();
        mapped = (listing?.skills || []).map((sk) => {
          const fm = sk?.frontmatter || {};
          const uri = String(sk?.uri || "");
          const name = String(sk?.name || fm.name || uri.split("/").filter(Boolean).pop() || "").trim();
          const description = String(sk?.description || fm.description || "");
          return { name, description, uri, entry: sk };
        }).filter((s) => s.name);
      }
      mcpSkillListings.set(serverName, { sc, skills: mapped });
      for (const s of mapped) out.push({ id: `${serverName}:${s.name}`, server: serverName, name: s.name, description: s.description, uri: s.uri });
    } catch {
      mcpSkillListings.set(serverName, { sc: null, skills: [] });
    }
  }
  return out;
}

export async function readMcpSkill(id, ref) {
  const str = String(id || "");
  const sep = str.indexOf(":");
  if (sep < 1) throw new Error(`Tên skill MCP không hợp lệ: ${id}`);
  const serverName = str.slice(0, sep);
  const skillName = str.slice(sep + 1);
  let cached = mcpSkillListings.get(serverName);
  if (!cached || !cached.skills.length) {
    await listMcpSkills();
    cached = mcpSkillListings.get(serverName);
  }
  const found = cached?.skills?.find((s) => s.name === skillName);
  if (!found || !cached?.sc) throw new Error(`Không tìm thấy skill MCP: ${id}`);
  const file = await cached.sc.read(found.entry, ref ? String(ref) : undefined);
  const body = file?.body ?? (typeof file?.text === "string" ? file.text : "");
  const lines = [`Nội dung skill MCP "${serverName}:${skillName}":`, ""];
  const entryFiles = Array.isArray(found.entry?.files) ? found.entry.files : [];
  const refs = entryFiles.map((f) => String(f?.uri || f?.path || "")).filter(Boolean);
  if (refs.length > 1) {
    const shown = refs.slice(0, 10);
    lines.push(`File đi kèm của skill (gọi lại công cụ skill với id="${serverName}:${skillName}" và ref=<đường dẫn> để đọc): ${shown.join(", ")}${refs.length > shown.length ? ` (và ${refs.length - shown.length} file khác)` : ""}`, "");
  }
  lines.push(sliceSkillBody(body));
  return lines.join("\n");
}
