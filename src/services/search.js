"use strict";
/* ===== Công cụ tìm kiếm web cho agent loop phía máy chủ =====
   web_search: Tavily (keyless hoặc TAVILY_API_KEY) -> DuckDuckGo Lite -> Wikipedia.
   web_fetch: tải một URL, trích xuất phần chữ, chặn địa chỉ nội bộ (SSRF). */
const WEB_SEARCH_TOOL = {
  type: "function",
  function: {
    name: "web_search",
    description: "Tìm kiếm thông tin trên Internet. Dùng khi câu hỏi cần dữ liệu mới nhất (tin tức, phiên bản phát hành, giá cả...) hoặc dữ kiện mà bạn không chắc chắn, thay vì đoán.",
    parameters: {
      type: "object",
      properties: { query: { type: "string", description: "Câu truy vấn tìm kiếm ngắn gọn" } },
      required: ["query"],
    },
  },
};
const WEB_FETCH_TOOL = {
  type: "function",
  function: {
    name: "web_fetch",
    description: "Tải nội dung của một URL cụ thể (trang web, bài viết) và trả về phần chữ đã trích xuất. Dùng sau web_search để đọc sâu một kết quả, hoặc khi người dùng đưa link cần đọc.",
    parameters: {
      type: "object",
      properties: { url: { type: "string", description: "URL cần đọc (http hoặc https)" } },
      required: ["url"],
    },
  },
};
function decodeHtmlEntities(s) {
  return String(s || "")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(parseInt(d, 10)))
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
}
function stripTags(s) {
  return decodeHtmlEntities(String(s || "").replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
}
/* web_fetch: tải một URL và trích xuất phần chữ đọc được. Chặn địa chỉ nội bộ
   (SSRF) kể cả sau redirect, giới hạn kích thước và thời gian chờ. */
function isPrivateHost(hostname) {
  const h = String(hostname || "").toLowerCase();
  return h === "localhost" || h === "::1" || h === "[::1]" || h === "0.0.0.0" ||
    h.endsWith(".local") || h.endsWith(".internal") ||
    /^127\./.test(h) || /^10\./.test(h) || /^192\.168\./.test(h) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(h) || /^169\.254\./.test(h);
}
async function fetchWebPage(urlStr) {
  let u;
  try { u = new URL(String(urlStr || "")); } catch { return { error: "URL không hợp lệ" }; }
  if (!["http:", "https:"].includes(u.protocol)) return { error: "Chỉ hỗ trợ http/https" };
  if (isPrivateHost(u.hostname)) return { error: "Địa chỉ nội bộ không được truy cập" };
  const r = await fetch(u.href, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; ChatbotBot/1.0)", Accept: "text/html,text/plain,text/markdown,application/json" },
    redirect: "follow",
    signal: AbortSignal.timeout(25000),
  });
  if (!r.ok) return { error: `HTTP ${r.status}` };
  try { if (isPrivateHost(new URL(r.url).hostname)) return { error: "Địa chỉ đích nội bộ không được truy cập" }; } catch {}
  if (Number(r.headers.get("content-length") || 0) > 2 * 1024 * 1024) return { error: "Trang quá lớn" };
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length > 2 * 1024 * 1024) return { error: "Trang quá lớn" };
  const ctype = (r.headers.get("content-type") || "").toLowerCase();
  const raw = buf.toString("utf8");
  let title = "", content = "";
  if (ctype.includes("html") || /<html[\s>]/i.test(raw.slice(0, 2000))) {
    title = stripTags((raw.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || "");
    const cleaned = raw
      .replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<nav[\s\S]*?<\/nav>/gi, " ").replace(/<footer[\s\S]*?<\/footer>/gi, " ")
      .replace(/<header[\s\S]*?<\/header>/gi, " ").replace(/<form[\s\S]*?<\/form>/gi, " ");
    content = stripTags(cleaned).slice(0, 12000);
  } else {
    content = raw.slice(0, 12000);
  }
  return { url: r.url || u.href, title, content };
}
async function searchWebDuckDuckGo(query) {
  const url = "https://lite.duckduckgo.com/lite/?q=" + encodeURIComponent(query);
  const r = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; ChatbotBot/1.0)" },
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const html = await r.text();
  const links = [];
  const anchorRe = /<a\b([^>]*)>([\s\S]*?)<\/a>/g;
  let m;
  while ((m = anchorRe.exec(html)) && links.length < 5) {
    if (!/result-link/.test(m[1])) continue;
    const href = (m[1].match(/href=["']([^"']+)["']/) || [])[1] || "";
    let finalUrl = href;
    try {
      const u = new URL(href.startsWith("//") ? "https:" + href : href, "https://duckduckgo.com");
      finalUrl = u.searchParams.get("uddg") || u.href;
    } catch {}
    links.push({ title: stripTags(m[2]), url: finalUrl, snippet: "" });
  }
  const snippetRe = /class=["']result-snippet["'][^>]*>([\s\S]*?)<\/td>/g;
  let i = 0, sm;
  while ((sm = snippetRe.exec(html)) && i < links.length) links[i++].snippet = stripTags(sm[1]);
  return links.filter((x) => x.title && x.url);
}
async function searchWebWikipedia(query) {
  const isVi = /[àáảãạăâđèéẻẽẹêếềểễệìíỉĩịòóỏõọôốồổỗộơớờởỡợùúủũụưứừửữựỳýỷỹỵđ]/i.test(query);
  const host = isVi ? "vi.wikipedia.org" : "en.wikipedia.org";
  const api = `https://${host}/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&srlimit=5&format=json`;
  const r = await fetch(api, { signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const j = await r.json();
  const hits = j?.query?.search || [];
  const out = [];
  for (const hit of hits.slice(0, 3)) {
    let snippet = stripTags(hit.snippet || "");
    try {
      const exUrl = `https://${host}/w/api.php?action=query&prop=extracts&explaintext=1&exintro=1&titles=${encodeURIComponent(hit.title)}&format=json`;
      const er = await fetch(exUrl, { signal: AbortSignal.timeout(15000) });
      if (er.ok) {
        const ej = await er.json();
        const page = Object.values(ej?.query?.pages || {})[0];
        if (page?.extract) snippet = page.extract.replace(/\s+/g, " ").trim().slice(0, 1200);
      }
    } catch {}
    out.push({
      title: hit.title,
      url: `https://${host}/wiki/${encodeURIComponent(hit.title.replace(/ /g, "_"))}`,
      snippet,
    });
  }
  return out;
}
/* Tavily Search API (mẫu tích hợp tham khảo cách OpenCode gọi): POST api.tavily.com/search,
   có TAVILY_API_KEY trong .env thì gửi Bearer, chưa có thì dùng chế độ keyless của Tavily. */
async function searchWebTavily(query) {
  const apiKey = (process.env.TAVILY_API_KEY || "").trim();
  const r = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : { "X-Tavily-Access-Mode": "keyless" }),
    },
    body: JSON.stringify({ query, search_depth: "basic", chunks_per_source: 3, max_results: 8 }),
    signal: AbortSignal.timeout(25000),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const j = await r.json();
  return (j.results || [])
    .map((x) => ({ title: x.title || "", url: x.url || "", snippet: String(x.content || "").slice(0, 1200) }))
    .filter((x) => x.url);
}
async function searchWeb(query) {
  const q = String(query || "").slice(0, 300).trim();
  if (!q) return [];
  try {
    const tavily = await searchWebTavily(q);
    if (tavily.length) return tavily;
  } catch {}
  try {
    const ddg = await searchWebDuckDuckGo(q);
    if (ddg.length) return ddg;
  } catch {}
  try { return await searchWebWikipedia(q); } catch { return []; }
}

export { WEB_SEARCH_TOOL, WEB_FETCH_TOOL, searchWeb, fetchWebPage };
