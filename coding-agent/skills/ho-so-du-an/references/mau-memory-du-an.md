# Mẫu mục hồ sơ dự án (MEMORY)

Mỗi mục gồm: nội dung bền vững, lý do, ngày ghi, và mục bị thay thế (nếu có).

- [2026-01-15] Lệnh kiểm tra chuẩn của dự án là `npm run check` vì package.json khai sẵn script này; mọi thay đổi mã đều chạy lệnh này trước khi bàn giao. (Thay thế mục cũ về "chạy test thủ công là đủ".)
- [2026-01-15] File bí mật `.env` không bao giờ được đọc/ghi qua coding agent; mẫu cấu hình chỉ dùng file `.example`.

Không ghi vào hồ sơ: tiến độ việc trong tuần, danh sách file vừa sửa, suy đoán chưa kiểm chứng, và bất kỳ khóa bí mật nào. Khi dùng công cụ memory, đọc lại bằng `action=read` trước khi `add`/`replace` để khớp văn bản chính xác.
