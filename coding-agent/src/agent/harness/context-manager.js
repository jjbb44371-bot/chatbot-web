"use strict";
export function trimHistoryForModel(messages) {
  const toolIdx = messages.map((m, i) => (m.role === "tool" ? i : -1)).filter((i) => i >= 0);
  const keepFrom = toolIdx.length > 4 ? toolIdx[toolIdx.length - 4] : Infinity;
  return messages.map((m, i) =>
    m.role === "tool" && i < keepFrom ? { ...m, content: String(m.content).slice(0, 600) } : m);
}

/* Ước lượng token xấp xỉ cho việc tự nén ngữ cảnh: tổng độ dài ký tự của
   JSON.stringify từng message chia 4; phần tử hình trong content dạng mảng
   tính 1000 token/phần tử (thay cho độ dài base64). */
export function estimateContextTokens(messages) {
  let total = 0;
  for (const m of messages || []) {
    if (Array.isArray(m?.content)) {
      for (const part of m.content) {
        if (part?.type === "image_url" || part?.image_url || part?.type === "image" || part?.type === "input_image")
          total += 1000;
        else
          total += JSON.stringify(part || "").length / 4;
      }
      total += JSON.stringify({ ...m, content: "" }).length / 4;
    } else {
      total += JSON.stringify(m || "").length / 4;
    }
  }
  return total;
}

export function messageTextForSummary(m) {
  const role = String(m?.role || "user");
  let text = "";
  if (typeof m?.content === "string") text = m.content;
  else if (Array.isArray(m?.content))
    text = m.content.map((p) => {
      if (typeof p === "string") return p;
      if (p?.type === "text") return String(p.text || "");
      if (p?.type === "image_url" || p?.image_url || p?.type === "image" || p?.type === "input_image") return "[ảnh]";
      return JSON.stringify(p || "");
    }).join("\n");
  else if (m?.content != null) text = String(m.content);
  if (m?.tool_calls?.length) text += `\n[tool_calls: ${JSON.stringify(m.tool_calls).slice(0, 1000)}]`;
  return `${role}: ${text}`;
}

export function extractTextContent(content) {
  if (typeof content === "string") return content;
  if (Array.isArray(content))
    return content.map((p) => (typeof p === "string" ? p : String(p?.text || ""))).join("");
  return String(content || "");
}

