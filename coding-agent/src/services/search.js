"use strict";
import { stripTags } from "./webfetch.js";
export const WEB_SEARCH_TOOL = {
  type: "function",
  function: {
    name: "websearch",
    description: "Tìm kiếm thông tin trên Internet. Dùng khi câu hỏi cần dữ liệu mới nhất (tin tức, phiên bản phát hành, giá cả...) hoặc dữ kiện mà bạn không chắc chắn, thay vì đoán.",
    parameters: {
      type: "object",
      properties: { query: { type: "string", description: "Câu truy vấn tìm kiếm ngắn gọn" } },
      required: ["query"],
    },
  },
};

export async function searchWebDuckDuckGo(query) {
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
export async function searchWebWikipedia(query) {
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
export async function searchWebTavily(query) {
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
export async function searchWeb(query) {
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

export { WEB_FETCH_TOOL, fetchWebPage, isPrivateHost, htmlToText } from "./webfetch.js";
