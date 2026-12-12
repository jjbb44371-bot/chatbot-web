# 01 — Bắt đầu nhanh

## Mục đích

Mở dự án từ con số 0 tới lúc chat được và mở được trang Code, bằng đúng các lệnh trong `README.md` gốc và `coding-agent/README.md` — không có máy chủ thứ hai.

## Yêu cầu

- Node.js **>= 22** (khai trong `package.json`, mục `engines`). Dự án dùng ES modules (`"type": "module"`), `node:sqlite` tích hợp sẵn và thư viện `dotenv`.
- Đã có thư mục `chatbot-web/` với `node_modules/` kèm theo (trên máy Android/FUSE, `npm install` có thể lỗi symlink `.bin`; README gốc hướng dẫn cài ở thư mục tạm rồi chép `node_modules` vào).

## Các bước

```bash
cd chatbot-web
# lần đầu (nếu chưa có node_modules):
npm install
# tạo cấu hình bí mật từ file mẫu .env.example, rồi điền NVIDIA_API_KEY thật
cp .env.example .env
npm run dev
```

- `npm run dev` chạy `node --watch src/server.js`, tự khởi động lại khi sửa code — đây là mặc định khi phát triển theo `AGENTS.md`.
- `npm run start` chỉ dùng khi chủ dự án nói rõ "start" (chạy chính thức). Không chạy `dev` và `start` cùng lúc vì trùng cổng **8080**; giết `npm` cần kiểm tra cả tiến trình con `node src/server.js` còn giữ cổng.
- Mở trình duyệt tại `http://127.0.0.1:8080`. Trang chat ở `/`, trang coding agent ở `/code.html` — cùng một tiến trình, cùng cổng, không có server riêng cho coding-agent.

## Kiểm tra nhanh không cần mở server

```bash
npm run check
```

Lệnh này chạy `node --check` trên `src/server.js`, các module backend, `public/app.js`, `public/code.js` và toàn bộ `coding-agent/src/` (danh sách đầy đủ nằm trong `package.json`). Phải đạt trước khi coi một thay đổi là xong.

## Chạy thử đường đầu tiên

1. Mở `http://127.0.0.1:8080`, gửi một tin ngắn như "xin chào" — trình duyệt gọi `POST /api/chat/stream`, server gọi NVIDIA bằng key trong `.env`, trả SSE về.
2. Nếu thấy lỗi kiểu chưa có key, log khởi động sẽ ghi trạng thái key phía server; xem chi tiết ở [02-cau-hinh-env.md](02-cau-hinh-env.md).
3. Vào mục **Code** trong phần cài đặt để mở `/code.html`, chọn workspace mẫu `workspace/sample-app`, gửi nhiệm vụ nhỏ dạng đọc-only trước (ví dụ: "liệt kê các file trong workspace").

## Lỗi thường gặp ngay lần đầu

- Cổng 8080 bị giữ: còn tiến trình `node server.js` cũ chưa tắt.
- `npm install` lỗi symlink trên thẻ nhớ FUSE: dùng cách cài ở thư mục tạm rồi chép `node_modules` (xem README gốc).
- Chat trả 503 `no_api_key`: file `.env` chưa có `NVIDIA_API_KEY` hợp lệ — xem [31-xu-ly-loi-thuong-gap.md](31-xu-ly-loi-thuong-gap.md).
