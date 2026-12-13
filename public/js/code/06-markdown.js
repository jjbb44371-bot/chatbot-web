"use strict";
/* ---------- Markdown tối giản + diff ---------- */

function renderInline(escaped) {
  const codes = [];
  let s = escaped.replace(/`([^`\n]+)`/g, (match, code) => {
    codes.push(code);
    return "\u0001" + (codes.length - 1) + "\u0002";
  });
  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  s = s.replace(
    /\[([^\]]+)\]\((https?:\/\/[^\s)]+|\/[^\s)]*|#[^\s)]*)\)/g,
    '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>'
  );
  s = s.replace(/\u0001(\d+)\u0002/g, (match, idx) => "<code>" + codes[Number(idx)] + "</code>");
  return s;
}

function codeRenderMarkdown(text) {
  const lines = String(text || "").replace(/\r\n?/g, "\n").split("\n");
  const inline = (raw) => renderInline(codeEscapeHtml(raw));
  let html = "";
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.trim().startsWith("```")) {
      const buf = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) { buf.push(lines[i]); i++; }
      if (i < lines.length) i++;
      html += "<pre><code>" + codeEscapeHtml(buf.join("\n")) + "</code></pre>";
      continue;
    }
    if (!line.trim()) { i++; continue; }
    const heading = line.match(/^(#{1,6})\s+(.*)$/);
    if (heading) {
      const level = heading[1].length;
      html += "<h" + level + ">" + inline(heading[2].trim()) + "</h" + level + ">";
      i++;
      continue;
    }
    if (/^\s*[-*]\s+/.test(line)) {
      html += "<ul>";
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        html += "<li>" + inline(lines[i].replace(/^\s*[-*]\s+/, "")) + "</li>";
        i++;
      }
      html += "</ul>";
      continue;
    }
    if (/^\s*\d+[.)]\s+/.test(line)) {
      html += "<ol>";
      while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) {
        html += "<li>" + inline(lines[i].replace(/^\s*\d+[.)]\s+/, "")) + "</li>";
        i++;
      }
      html += "</ol>";
      continue;
    }
    const buf = [line];
    i++;
    while (
      i < lines.length && lines[i].trim() &&
      !lines[i].trim().startsWith("```") &&
      !/^(#{1,6})\s+/.test(lines[i]) &&
      !/^\s*[-*]\s+/.test(lines[i]) &&
      !/^\s*\d+[.)]\s+/.test(lines[i])
    ) { buf.push(lines[i]); i++; }
    html += "<p>" + buf.map(inline).join("<br>") + "</p>";
  }
  return html;
}

function renderDiffInto(container, diff) {
  container.innerHTML = "";
  String(diff || "").split("\n").forEach((line) => {
    const row = document.createElement("div");
    row.className = "diff-line " + (line.startsWith("+") ? "diff-add" : line.startsWith("-") ? "diff-del" : "diff-ctx");
    row.textContent = line;
    container.appendChild(row);
  });
}

function buildDiffBox(diff) {
  const box = document.createElement("div");
  box.className = "diff-box";
  renderDiffInto(box, diff);
  return box;
}
