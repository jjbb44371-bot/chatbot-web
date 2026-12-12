"use strict";
import { parseDocument, DomUtils } from "htmlparser2";
export const WEB_FETCH_TOOL = {
  type: "function",
  function: {
    name: "webfetch",
    description: "Tải nội dung của một URL cụ thể (trang web, bài viết) và trả về phần chữ đã trích xuất. Dùng sau websearch để đọc sâu một kết quả, hoặc khi người dùng đưa link cần đọc.",
    parameters: {
      type: "object",
      properties: {
        url: { type: "string", description: "URL cần đọc (http hoặc https)" },
        format: { type: "string", enum: ["markdown", "text", "html"], description: "Định dạng nội dung trả về (mặc định markdown)" },
        timeout: { type: "number", description: "Thời gian chờ tối đa theo mili giây (mặc định 25000, tối đa 120000)" },
      },
      required: ["url"],
    },
  },
};

export function decodeHtmlEntities(s) {
  return String(s || "")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(parseInt(d, 10)))
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
}
export function stripTags(s) {
  return decodeHtmlEntities(String(s || "").replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
}

const HTML_SKIP_TAGS = new Set(["script", "style", "nav", "footer", "header", "form", "svg", "noscript", "iframe", "select", "textarea", "button", "input", "img", "video", "audio", "head"]);
function renderHtmlNode(node, markdown, listDepth) {
  if (!node) return "";
  if (node.type === "text") return markdown ? node.data.replace(/\s+/g, " ") : node.data.replace(/\s+/g, " ");
  if (node.type !== "tag" && node.type !== "root") return "";
  const tag = node.name || "";
  if (HTML_SKIP_TAGS.has(tag)) return "";
  const children = () => (node.children || []).map((c) => renderHtmlNode(c, markdown, listDepth)).join("");
  if (/^h[1-6]$/.test(tag)) {
    const inner = children().trim();
    return markdown && inner ? `\n${"#".repeat(Number(tag[1]))} ${inner}\n` : `\n${inner}\n`;
  }
  if (tag === "pre") {
    const inner = DomUtils.textContent(node).replace(/\r\n/g, "\n").trimEnd();
    return markdown ? `\n\`\`\`\n${inner}\n\`\`\`\n` : `\n${inner}\n`;
  }
  if (tag === "br") return "\n";
  if (tag === "hr") return markdown ? "\n---\n" : "\n";
  if (tag === "ul" || tag === "ol") return "\n" + (node.children || []).map((c) => renderHtmlNode(c, markdown, listDepth + 1)).join("") + "\n";
  if (tag === "li") {
    const inner = children().trim();
    return inner ? `${"  ".repeat(Math.max(0, listDepth - 1))}- ${inner}\n` : "";
  }
  if (tag === "tr") {
    const cells = (node.children || []).filter((c) => c.name === "td" || c.name === "th").map((c) => DomUtils.textContent(c).replace(/\s+/g, " ").trim());
    return cells.length ? cells.join(" | ") + "\n" : "";
  }
  if (tag === "a") {
    const inner = children().trim();
    const href = node.attribs?.href || "";
    return markdown && href && inner ? `[${inner}](${href})` : inner || href;
  }
  if (markdown && (tag === "strong" || tag === "b")) { const i2 = children().trim(); return i2 ? `**${i2}**` : ""; }
  if (markdown && (tag === "em" || tag === "i")) { const i2 = children().trim(); return i2 ? `*${i2}*` : ""; }
  if (markdown && tag === "code") { const i2 = children().trim(); return i2 ? `\`${i2}\`` : ""; }
  if (tag === "blockquote") return "\n" + children().trim() + "\n";
  const inner = children();
  if (["p", "div", "section", "article", "main", "table", "figure", "figcaption"].includes(tag)) return `\n${inner}\n`;
  return inner;
}
export function htmlToText(raw, markdown) {
  const doc = parseDocument(String(raw || ""));
  let title = "";
  const findTitle = (n) => {
    if (title) return;
    if (n.type === "tag" && n.name === "title") { title = DomUtils.textContent(n).replace(/\s+/g, " ").trim(); return; }
    for (const c of n.children || []) findTitle(c);
  };
  findTitle(doc);
  const bodyNode = DomUtils.findOne((n) => n.type === "tag" && n.name === "body", doc.children || []) || doc;
  const content = renderHtmlNode(bodyNode, markdown, 0)
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return { title, content };
}
/* webfetch: tải một URL và trích xuất phần chữ đọc được. Chặn địa chỉ nội bộ
   (SSRF) kể cả sau redirect, giới hạn kích thước và thời gian chờ. */
export function isPrivateHost(hostname) {
  const h = String(hostname || "").toLowerCase();
  return h === "localhost" || h === "::1" || h === "[::1]" || h === "0.0.0.0" ||
    h.endsWith(".local") || h.endsWith(".internal") ||
    /^127\./.test(h) || /^10\./.test(h) || /^192\.168\./.test(h) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(h) || /^169\.254\./.test(h);
}
export async function fetchWebPage(urlStr, options = {}) {
  const format = ["markdown", "text", "html"].includes(options.format) ? options.format : "markdown";
  const timeoutMs = Math.min(120000, Math.max(1000, Math.floor(Number(options.timeout) || 25000)));
  let u;
  try { u = new URL(String(urlStr || "")); } catch { return { error: "URL không hợp lệ" }; }
  if (!["http:", "https:"].includes(u.protocol)) return { error: "Chỉ hỗ trợ http/https" };
  if (isPrivateHost(u.hostname)) return { error: "Địa chỉ nội bộ không được truy cập" };
  const r = await fetch(u.href, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; ChatbotBot/1.0)", Accept: "text/html,text/plain,text/markdown,application/json" },
    redirect: "follow",
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!r.ok) return { error: `HTTP ${r.status}` };
  try { if (isPrivateHost(new URL(r.url).hostname)) return { error: "Địa chỉ đích nội bộ không được truy cập" }; } catch {}
  if (Number(r.headers.get("content-length") || 0) > 2 * 1024 * 1024) return { error: "Trang quá lớn" };
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length > 2 * 1024 * 1024) return { error: "Trang quá lớn" };
  const ctype = (r.headers.get("content-type") || "").toLowerCase();
  const raw = buf.toString("utf8");
  let title = "", content = "";
  if (format === "html") {
    title = stripTags((raw.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || "");
    content = raw.slice(0, 12000);
  } else if (ctype.includes("html") || /<html[\s>]/i.test(raw.slice(0, 2000))) {
    try {
      const converted = htmlToText(raw, format === "markdown");
      title = converted.title;
      content = converted.content.slice(0, 12000);
    } catch {
      title = stripTags((raw.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || "");
      content = stripTags(raw).slice(0, 12000);
    }
  } else {
    content = raw.slice(0, 12000);
  }
  return { url: r.url || u.href, title, content, format };
}
