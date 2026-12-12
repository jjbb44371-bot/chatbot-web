import crypto from "node:crypto";
export function parseTextToolCalls(content) {
  const calls = [];
  const re = /<invoke name="([^"]+)">([\s\S]*?)<\/invoke>/g;
  let m;
  while ((m = re.exec(String(content || "")))) {
    const inner = m[2];
    const getParam = (tag) => ((inner.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`)) || [])[1] || "").trim();
    const args = {};
    const q = getParam("query"); if (q) args.query = q;
    const url = getParam("url"); if (url) args.url = url;
    calls.push({ id: `call_${crypto.randomUUID()}`, type: "function", function: { name: m[1], arguments: JSON.stringify(args) } });
  }
  return calls;
}
export function stripToolMarkup(content) {
  let t = String(content || "");
  if (!/<tool_call>|<invoke|]minimax\[>/.test(t)) return t;
  return t
    .replace(/<tool_call>[\s\S]*?<\/tool_call>/g, "")
    .replace(/<invoke[\s\S]*?<\/invoke>/g, "")
    .replace(/<tool_call>|<\/tool_call>|<invoke[^>]*>|<\/invoke>|<query>|<\/query>|<url>|<\/url>/g, "")
    .split("]<]minimax[>[").join(" ")
    .split("]<]minimax[>").join(" ")
    .replace(/minimax\[>/g, "")
    .trim();
}
