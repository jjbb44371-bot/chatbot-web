"use strict";
import matter from "gray-matter";

/* Đọc frontmatter bằng gray-matter (cùng thư viện OpenCode dùng cho kỹ năng
   và lệnh): YAML chuẩn gồm block scalar, chuỗi trích dẫn và map lồng nhau. */
export function parseSkillFile(text, id) {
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
  const meta = {};
  if (data.metadata && typeof data.metadata === "object") {
    for (const [k, v] of Object.entries(data.metadata)) meta[k] = String(v);
  }
  const autoinvokeHidden =
    String(meta["opencode/autoinvoke"] || "").toLowerCase() === "false" ||
    String(data["disable-model-invocation"] || "").toLowerCase() === "true";
  const allowedToolsRaw = typeof data["allowed-tools"] === "string" ? data["allowed-tools"]
    : (typeof data.allowedTools === "string" ? data.allowedTools : "");
  return {
    id,
    name: typeof data.name === "string" ? data.name.trim() : "",
    description: typeof data.description === "string" ? data.description.trim() : "",
    license: typeof data.license === "string" ? data.license : "",
    compatibility: typeof data.compatibility === "string" ? data.compatibility : "",
    allowedTools: allowedToolsRaw ? allowedToolsRaw.split(/\s+/).filter(Boolean) : [],
    metadata: meta,
    autoinvokeHidden,
    body: String(body || "").trim(),
  };
}

/* Cảnh báo chuẩn Agent Skills (không chặn nạp — runtime vẫn linh hoạt như
   OpenCode V2): name 1-64 ký tự [a-z0-9-], không đầu/cuối là '-', không '--',
   khớp tên thư mục; description 1-1024 ký tự. */
export function validateSkill(parsed, dirName) {
  const warnings = [];
  if (!parsed.name) warnings.push(`thiếu trường name (chuẩn Agent Skills yêu cầu)`);
  else {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(parsed.name)) warnings.push(`name không hợp lệ: ${parsed.name}`);
    if (parsed.name.length > 64) warnings.push(`name dài hơn 64 ký tự`);
    if (dirName && parsed.name !== dirName) warnings.push(`name "${parsed.name}" không khớp tên thư mục "${dirName}"`);
  }
  if (!parsed.description) warnings.push(`thiếu description (sẽ không được quảng cáo cho model)`);
  else if (parsed.description.length > 1024) warnings.push(`description dài hơn 1024 ký tự`);
  if (parsed.compatibility && parsed.compatibility.length > 500) warnings.push(`compatibility dài hơn 500 ký tự`);
  return warnings;
}

