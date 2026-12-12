// Tiện ích HTTP thuần: gửi JSON, đọc body JSON có giới hạn, parse query string.
import { badRequest } from "./errors.mjs";

export function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
  });
  res.end(body);
}

export function readJsonBody(req, { limitBytes = 1024 * 1024 } = {}) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > limitBytes) {
        reject(badRequest(`Body vượt quá giới hạn ${limitBytes} byte.`));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      const text = Buffer.concat(chunks).toString("utf8").trim();
      if (!text) return resolve({});
      try {
        resolve(JSON.parse(text));
      } catch {
        reject(badRequest("Body không phải JSON hợp lệ."));
      }
    });
    req.on("error", reject);
  });
}

export function parseQuery(url) {
  const query = {};
  for (const [key, value] of url.searchParams.entries()) {
    if (key in query) query[key] = [].concat(query[key], value);
    else query[key] = value;
  }
  return query;
}
