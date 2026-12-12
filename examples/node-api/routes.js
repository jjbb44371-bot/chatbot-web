// Định nghĩa route dạng hàm thuần (nhận request đã đọc sẵn) để test được
// mà không cần mở cổng mạng. server.js chỉ việc nối HTTP vào các hàm này.
import { createItem, deleteItem, getItem, listItems } from "./store.js";

function json(status, body) {
  return { status, body };
}

export function routes(method, pathname, body) {
  if (method === "GET" && pathname === "/api/health") {
    return json(200, { ok: true, service: "example-node-api" });
  }
  if (method === "GET" && pathname === "/api/items") {
    return json(200, { items: listItems() });
  }
  if (method === "POST" && pathname === "/api/items") {
    const item = createItem(body || {});
    if (!item) return json(400, { error: "name_required", detail: "Thiếu trường name không rỗng" });
    return json(201, { item });
  }
  const m = pathname.match(/^\/api\/items\/(\d+)$/);
  if (m && method === "GET") {
    const item = getItem(m[1]);
    return item ? json(200, { item }) : json(404, { error: "not_found", detail: "Không tìm thấy mục" });
  }
  if (m && method === "DELETE") {
    return deleteItem(m[1])
      ? json(200, { ok: true })
      : json(404, { error: "not_found", detail: "Không tìm thấy mục" });
  }
  return json(404, { error: "route_not_found", detail: "Không có route này" });
}
