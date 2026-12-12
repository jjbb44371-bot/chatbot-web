# 03 — Tài khoản và phiên đăng nhập

## Mô hình tài khoản

- Đăng ký chỉ cần **tên đăng nhập + mật khẩu**, không cần email (`POST /api/auth/register`).
- Quy tắc hợp lệ áp dụng cả hai phía (trình duyệt và máy chủ là nguồn sự thật): username 3–32 ký tự thuộc `[A-Za-z0-9_.-]`, mật khẩu 8–128 ký tự và không được bằng username. Gọi API trực tiếp cũng không bỏ qua được vì server kiểm tra lại.
- Mật khẩu được băm bằng **scrypt** (`hashPassword` trong `src/server.js`), phiên đăng nhập dùng **bearer token** lưu ở bảng `auth_tokens`.
- Đăng nhập/đăng xuất: `POST /api/auth/login` trả `{token, user}`; `POST /api/auth/logout` thu hồi token; `GET /api/auth/me` trả thông tin tài khoản từ token hiện tại.
- Coding agent dùng **chung tài khoản** với chatbot: cùng origin nên phiên trong `localStorage` dùng cho cả `/` và `/code.html`, không truyền token trên URL. route `/api/coding/me` tương ứng.

## Khách vãng lai (guest)

- Chưa đăng nhập vẫn chat được, nhưng hội thoại là tạm thời: server không lưu gì, file đính kèm chỉ xử lý trong bộ nhớ, cài đặt chỉ giữ ở trình duyệt.
- Tính năng chỉ dành cho tài khoản: lưu lịch sử đoạn chat, đồng bộ cài đặt lên server, lưu file đính kèm, **deep-thinking**, và toàn bộ coding agent. Server bỏ qua các yêu cầu `webSearch`/`deepThink` của guest thay vì báo lỗi.

## Phiên chat thường

- `POST /api/sessions` tạo đoạn mới; `GET /api/sessions` liệt kê của chính tài khoản; `GET /api/sessions/<id>` xem chi tiết + toàn bộ tin nhắn (chỉ chủ sở hữu); `DELETE /api/sessions/<id>` xóa đoạn và file đính kèm trên đĩa.
- Dữ liệu nằm trong `data/chatbot.db` (SQLite qua `node:sqlite`): bảng `users`, `auth_tokens`, `sessions`, `messages`, `settings`, `attachments`. Thư mục `data/` không được phục vụ tĩnh qua HTTP.
- Cài đặt theo tài khoản qua `GET/PUT /api/settings`: model, style, `deepThink`, `webSearch`, hướng dẫn tùy chỉnh (đã lọc nội dung và giới hạn 1.000 ký tự phía server). API này không bao giờ trả system prompt.

## Phiên coding agent

- Nằm trong cơ sở dữ liệu riêng `coding-agent/data/coding.db`: bảng `sessions` (gắn `user_id` dùng chung với tài khoản chatbot), `events` (toàn bộ timeline tin nhắn + bước công cụ), `schedules`.
- Các route liên quan trong `src/server.js`: `GET /api/coding/sessions`, `GET/PATCH/DELETE /api/coding/sessions/<id>`, các route phụ `/clear`, `/compact`, `/goal`, `/undo|redo`, `/fork`, `/export` qua giao diện.

## Quy tắc cách ly

Phiên và cài đặt là strictly per-user: một tài khoản không đọc được phiên của tài khoản khác; mọi truy vấn đều lọc theo `user_id`. Khi báo lỗi, không đưa session id hay token ra giao diện.
