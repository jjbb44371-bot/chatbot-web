// Ánh xạ đuôi file -> Content-Type cho máy chủ tĩnh tối thiểu.

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".ico": "image/x-icon",
};

export function mimeFor(filePath) {
  const name = String(filePath).toLowerCase();
  const dot = name.lastIndexOf(".");
  if (dot === -1) return "application/octet-stream";
  return MIME_TYPES[name.slice(dot)] ?? "application/octet-stream";
}

export function isPreviewable(filePath) {
  const type = mimeFor(filePath);
  return type.startsWith("text/") || type.startsWith("image/") || type === "application/json; charset=utf-8";
}
