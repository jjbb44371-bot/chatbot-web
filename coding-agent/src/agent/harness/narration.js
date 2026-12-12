"use strict";
import * as mcpClient from "../../services/mcp-client.js";
import { parseToolArgs } from "../../services/llm.js";
export const VISION_MODEL_HINTS = ["minimax-m3", "nemotron-3.5-super-vl", "inkling-2", "-vl-", "vision"];
export function modelCanSeeImages(model) {
  const m = String(model || "").toLowerCase();
  return VISION_MODEL_HINTS.some((h) => m.includes(h));
}


export function summarizeArgs(toolName, args) {
  if (mcpClient.isMcpTool(toolName)) {
    try { return JSON.stringify(args || {}).slice(0, 200); } catch { return toolName; }
  }
  if (toolName === "patch") {
    const n = (String(args?.patch || "").match(/\*\*\* (?:Add|Update|Delete) File:/g) || []).length;
    return `${n} file`;
  }
  if (toolName === "question") return String(args?.question || "").slice(0, 200);
  if (toolName === "execute") return String(args?.code || "").split("\n")[0].slice(0, 120);
  if (toolName === "browser_open") return String(args?.url || "") + (args?.engine && args.engine !== "auto" ? ` [engine: ${args.engine}]` : "");
  if (toolName === "browser_act") return `${args?.action || ""} ${args?.ref || ""}`.trim();
  if (toolName === "browser_snapshot" || toolName === "browser_screenshot" || toolName === "browser_close") return String(args?.pageId || "*");
  if (toolName === "subagent") {
    if (Array.isArray(args?.tasks) && args.tasks.length)
      return `tasks (${args.tasks.length}): ${args.tasks.map((t) => String(t?.profile || "explore")).join(", ")}`;
    return `${args?.profile || ""}: ${String(args?.task || "").slice(0, 120)}`;
  }
  if (toolName === "memory") return `${args?.target || "memory"}: ${args?.action || "read"}`;
  if (toolName === "skill") return String(args?.id || "");
  if (toolName === "shell_status" || toolName === "shell_kill" || toolName === "shell_write") return String(args?.jobId || "");
  if (toolName === "shell")
    return [args?.command, ...(Array.isArray(args?.args) ? args.args : [])].filter(Boolean).join(" ");
  return String(args?.path || args?.query || args?.url || args?.pattern || "").slice(0, 200);
}

export function describeToolCall(toolName, args) {
  const pathOf = () => String(args?.path || "").slice(0, 80);
  switch (toolName) {
    case "read": return `đọc ${pathOf() || "file"}`;
    case "glob": return `tìm file theo mẫu ${String(args?.pattern || "").slice(0, 60)}`;
    case "grep": return `tìm "${String(args?.pattern || "").slice(0, 40)}" trong mã nguồn`;
    case "edit": return `sửa ${pathOf()}`;
    case "write": return `ghi file ${pathOf()}`;
    case "patch": return "áp bản vá nhiều file";
    case "shell": return `chạy lệnh ${summarizeArgs(toolName, args)}`;
    case "websearch": return `tìm kiếm trên web: ${String(args?.query || "").slice(0, 60)}`;
    case "webfetch": return `mở trang ${String(args?.url || "").slice(0, 80)}`;
    case "question": return "hỏi bạn một câu";
    case "skill": return `nạp kỹ năng ${String(args?.id || "")}`;
    case "subagent": return Array.isArray(args?.tasks) && args.tasks.length
      ? `giao ${Math.min(3, args.tasks.length)} việc con cho subagent chạy song song`
      : `giao việc con cho subagent (${args?.profile || "explore"})`;
    case "memory": return `${args?.action || "read"} bộ nhớ bền vững (${args?.target || "memory"})`;
    case "execute": return "chạy đoạn code điều phối công cụ";
    case "browser_open": return `mở trang bằng trình duyệt: ${String(args?.url || "").slice(0, 80)}`;
    case "browser_act": return `thao tác trên trang (${args?.action || ""})`;
    case "browser_snapshot": return "chụp lại cấu trúc trang";
    case "browser_screenshot": return "chụp ảnh màn hình trang";
    case "browser_close": return "đóng trang trình duyệt";
    case "worktree_create": return `tạo worktree ${args?.name || ""}`;
    case "worktree_list": return "liệt kê worktree";
    case "worktree_remove": return `xoá worktree ${args?.name || ""}`;
    case "shell_status": return "xem tiến trình nền";
    case "shell_kill": return "dừng tiến trình nền";
    case "shell_write": return "gửi dữ liệu vào tiến trình nền";
    default: return toolName;
  }
}

/* Câu cập nhật dự phòng khi model không viết chữ kèm lời gọi công cụ: vòng
   lặp tự nói một câu ngắn dựa trên các công cụ sắp gọi để người dùng không
   phải nhìn màn hình im lặng (câu này chỉ hiển thị trực tiếp, không lưu
   vào lịch sử hội thoại). */
/* Quét văn bản đầu ra tìm URL máy chủ dev nội bộ (localhost/127.0.0.1 kèm cổng)
   để giao diện tự mở bảng xem trước — kiểu Bolt phát hiện cổng khi chạy dev. */
export function findPreviewUrls(text) {
  const found = [];
  const seen = new Set();
  const add = (port) => {
    const n = Number(port);
    if (!n || n < 1024 || n > 65535 || seen.has(n)) return;
    seen.add(n);
    found.push({ port: n, url: `http://127.0.0.1:${n}/` });
  };
  const re = /(https?:\/\/(?:localhost|127\.0\.0\.1):(\d{2,5})(?:[^\s"'<>)]*)?)/gi;
  let m;
  while ((m = re.exec(String(text || "")))) add(m[2]);
  const portRes = [
    /(?:listening|running|started|server)[^\n]{0,80}?\bport\s*[:=]?\s*(\d{2,5})\b/i,
    /\bport\s*[:=]\s*(\d{2,5})\b[^\n]{0,40}(?:http|listen|server)/i,
  ];
  for (const pr of portRes) {
    const pm = String(text || "").match(pr);
    if (pm) add(pm[1]);
  }
  return found;
}

export function narrationForToolCalls(toolCalls) {
  const phrases = [];
  for (const tc of toolCalls.slice(0, 3)) {
    const name = tc.function?.name || "";
    let args = {};
    try { args = parseToolArgs(tc); } catch {}
    phrases.push(describeToolCall(name, args));
  }
  return phrases.length ? `Tôi sẽ ${phrases.join(", ")}.` : "";
}

