---
description: Xử lý và kiểm chứng dữ liệu CSV/JSON đầu vào
agent: build
---
Xử lý dữ liệu theo yêu cầu: $ARGUMENTS

1. Đọc file dữ liệu thật trước (đường dẫn ưu tiên: $1); báo số dòng/cột, các cột, và mẫu 3 dòng đầu (che giá trị nhạy cảm nếu có).
2. Kiểm tra chất lượng: dòng thiếu trường, giá trị ngày/số không nhất quán, trùng khóa, ký tự lạ/encoding.
3. Thực hiện đúng biến đổi được yêu cầu bằng script ngắn gọn trong workspace; không ghi đè file gốc khi chưa sao lưu — tạo file đầu ra mới và nêu đường dẫn.
4. Báo cáo: số dòng vào/ra, số dòng bị loại kèm lý do, và cách kiểm tra lại nhanh bằng đầu ra mẫu.
