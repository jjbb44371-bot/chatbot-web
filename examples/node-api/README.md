# Ví dụ node-api

API nhỏ thuần Node.js (>= 22), **không cần cài dependency nào**: HTTP server chỉ dùng module `node:http` của thư viện chuẩn.

## Cấu trúc

- `server.js` — điểm vào: tạo HTTP server, đọc JSON body, nghe tại `127.0.0.1:4173` (đổi bằng `PORT`).
- `routes.js` — toàn bộ định nghĩa route dạng hàm thuần `routes(method, pathname, body)` trả `{status, body}`; tách vậy để test không cần mở cổng.
- `store.js` — kho dữ liệu trong bộ nhớ (Map), tách khỏi tầng HTTP.
- `test.mjs` — test bằng `node:test` + `node:assert` tích hợp sẵn.

## Chạy thử

```bash
cd examples/node-api
node server.js
# ở cửa sổ khác:
curl http://127.0.0.1:4173/api/health
curl -X POST http://127.0.0.1:4173/api/items -H 'content-type: application/json' -d '{"name":"hello"}'
curl http://127.0.0.1:4173/api/items
```

## Chạy test

```bash
node --test test.mjs
# hoặc: npm test
```

Mong đợi: 5 test PASS (health, tạo mục, thiếu name bị 400, GET/DELETE theo id, route lạ 404).

## Học được gì

Mẫu tách `server (I/O)` / `routes (logic)` / `store (dữ liệu)` giúp test logic HTTP mà không cần khởi động server thật — cùng ý tưởng tách tầng mà dự án chính dùng (server.js nối HTTP vào các service).
