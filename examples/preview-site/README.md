# preview-site — trang tĩnh nhỏ minh hoạ bảng xem trước cổng dev

Máy chủ tĩnh thuần Node phục vụ `public/` và cấp API danh mục file
(`/api/catalog`) để trang chính vẽ bảng file rồi xem trước trong khung iframe.
Đây là mô hình rút gọn của cơ chế xem trước: server liệt kê file,
trình duyệt chọn một dòng và nạp file đó vào khung xem trước.

## Chạy

```bash
cd examples/preview-site
node server.mjs        # mặc định http://127.0.0.1:3200 (PORT/HOST đổi được)
```

Mở địa chỉ trên trong trình duyệt, bấm vào một dòng trong bảng để xem trước.

## Test

```bash
node --test test.mjs
```

Test mở máy chủ trên cổng tạm (`listen(0)`) nên không dùng cổng 8080.

## Cấu trúc

- `server.mjs` — `createServer()`: tĩnh trong `public/`, chặn `../`, 2 API JSON.
- `lib/catalog.mjs` — quét `public/` thành danh mục {path, title, size, type}.
- `lib/mime.mjs` — ánh xạ đuôi file sang Content-Type.
- `public/index.html` — khung trang chứa bảng file và khung xem trước.
- `public/style.css` — giao diện bảng, sáng/tối theo hệ thống.
- `public/app.js` — tải `/api/catalog`, vẽ bảng, nối click → xem trước.
- `test.mjs` — test `node:test` gọi tĩnh + API bằng `fetch` nội bộ.
