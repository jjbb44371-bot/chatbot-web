#!/usr/bin/env node
// Máy chủ http thuần Node (không framework) với routing tự viết ở src/router.mjs.
// Chạy: node server.mjs            (mặc định 127.0.0.1:3100, đổi bằng PORT/HOST)
//       PORT=3200 node server.mjs
// Test tự động dùng cổng tạm (listen 0) nên không xung đột với cổng dev của dự án chính.
import http from "node:http";
import { pathToFileURL } from "node:url";
import { Router } from "./src/router.mjs";
import { ItemStore } from "./src/store.mjs";
import { createHandlers, buildRouter } from "./src/handlers.mjs";
import { HttpError, toErrorBody } from "./src/errors.mjs";
import { readJsonBody, parseQuery, sendJson } from "./src/http-util.mjs";

const BODY_METHODS = new Set(["POST", "PUT", "PATCH"]);

export function createApp({ store = new ItemStore(), router = new Router() } = {}) {
  const handlers = createHandlers(store);
  buildRouter(handlers, router);

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || "/", "http://127.0.0.1");
      const { handler, params } = router.match(req.method || "GET", url.pathname);
      const body = BODY_METHODS.has(req.method || "") ? await readJsonBody(req) : {};
      const result = await handler({ params, query: parseQuery(url), body, req });
      sendJson(res, result.status ?? 200, result.body ?? {});
    } catch (err) {
      if (err instanceof HttpError) {
        sendJson(res, err.status, toErrorBody(err));
      } else {
        console.error("Lỗi nội bộ:", err);
        sendJson(res, 500, { error: { code: "internal_error", message: "Lỗi máy chủ nội bộ." } });
      }
    }
  });
  server.router = router;
  server.store = store;
  return server;
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const port = Number(process.env.PORT || 3100);
  const host = process.env.HOST || "127.0.0.1";
  const app = createApp();
  app.listen(port, host, () => {
    console.log(`express-like-api đang nghe tại http://${host}:${port}`);
    for (const route of app.router.listRoutes()) console.log(`  ${route}`);
  });
}
