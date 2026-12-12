// Handler thuần: nhận ctx { params, query, body } -> trả { status, body }. Server chịu trách nhiệm gửi HTTP.
import { notFound } from "./errors.mjs";
import { validateIdParam, validateProductInput } from "./validate.mjs";

export function createHandlers(store) {
  return {
    health() {
      return { status: 200, body: { ok: true, service: "express-like-api" } };
    },

    index({ routes }) {
      return {
        status: 200,
        body: { service: "express-like-api", routes, usage: "GET /health, GET/POST /api/items, GET/PATCH/DELETE /api/items/:id" },
      };
    },

    listItems({ query }) {
      const items = store.list({
        search: typeof query.search === "string" ? query.search : null,
        inStockOnly: query.inStock === "true" || query.inStock === "1",
      });
      return { status: 200, body: { data: items, total: items.length } };
    },

    createItem({ body }) {
      const input = validateProductInput(body);
      const item = store.create(input);
      return { status: 201, body: { data: item } };
    },

    getItem({ params }) {
      const item = store.get(validateIdParam(params.id));
      if (!item) throw notFound(`Sản phẩm id=${params.id}`);
      return { status: 200, body: { data: item } };
    },

    updateItem({ params, body }) {
      const id = validateIdParam(params.id);
      const patch = validateProductInput(body, { partial: true });
      const item = store.update(id, patch);
      if (!item) throw notFound(`Sản phẩm id=${params.id}`);
      return { status: 200, body: { data: item } };
    },

    deleteItem({ params }) {
      const item = store.remove(validateIdParam(params.id));
      if (!item) throw notFound(`Sản phẩm id=${params.id}`);
      return { status: 200, body: { data: item, deleted: true } };
    },
  };
}

export function buildRouter(handlers, routerLike) {
  const router = routerLike;
  router.get("/", (ctx) => handlers.index({ ...ctx, routes: router.listRoutes() }));
  router.get("/health", handlers.health);
  router.get("/api/items", handlers.listItems);
  router.post("/api/items", handlers.createItem);
  router.get("/api/items/:id", handlers.getItem);
  router.patch("/api/items/:id", handlers.updateItem);
  router.delete("/api/items/:id", handlers.deleteItem);
  return router;
}
