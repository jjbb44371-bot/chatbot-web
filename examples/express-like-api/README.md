# express-like-api — HTTP server thuần Node, routing tự viết

Minh hoạ cách dựng API CRUD bằng `node:http` mà không cần framework:
router pattern `:id`, handler trả `{ status, body }`, lỗi có cấu trúc JSON.

## Chạy

```bash
cd examples/express-like-api
node server.mjs                 # mặc định http://127.0.0.1:3100
PORT=3200 node server.mjs       # đổi cổng qua PORT (HOST cũng đổi được)
```

Thử nhanh:

```bash
curl http://127.0.0.1:3100/health
curl -X POST http://127.0.0.1:3100/api/items -H 'Content-Type: application/json' \
  -d '{"name":"Bàn phím","price":900000,"stock":4}'
curl http://127.0.0.1:3100/api/items?inStock=true
curl -X PATCH http://127.0.0.1:3100/api/items/1 -H 'Content-Type: application/json' -d '{"price":800000}'
curl -X DELETE http://127.0.0.1:3100/api/items/1
```

## Test

```bash
node --test test.mjs
```

Test mở máy chủ trên cổng tạm (`listen(0)`) và gọi bằng `fetch` nội bộ,
không chiếm cổng dev 8080 của dự án chính.

## Cấu trúc

- `server.mjs` — `createApp()` + điểm vào khi chạy trực tiếp.
- `src/router.mjs` — `Router` biên dịch pattern `:param` thành regex, trả 404/405.
- `src/handlers.mjs` — handler thuần cho health/CRUD, map route vào router.
- `src/store.mjs` — `ItemStore` trong bộ nhớ (Map theo id).
- `src/validate.mjs` — kiểm chứng body, gom lỗi trường vào `details`.
- `src/http-util.mjs` — gửi JSON, đọc body có giới hạn byte, parse query.
- `src/errors.mjs` — `HttpError` và body lỗi `{ error: { code, message } }`.
- `test.mjs` — test tích hợp bằng `node:test` + `fetch`.
