---
name: document-api
description: Viết tài liệu API khớp với route/hàm thật trong code. Dùng khi người dùng nhờ mô tả endpoint, thêm ví dụ gọi API, hoặc cập nhật tài liệu cho một module giao tiếp.
---
# Tài liệu API

1. Đọc route/hàm xử lý và các hàm kề hỗ trợ trước khi viết; tài liệu phải khớp code hiện tại kể cả mã lỗi.
2. Mỗi endpoint ghi: phương thức + đường dẫn, xác thực cần có, tham số truy vấn/body kèm kiểu và bắt buộc hay không, phản hồi mẫu tối thiểu, mã lỗi có thể gặp kèm ý nghĩa.
3. Cung cấp ví dụ gọi chạy được (curl hoặc fetch) dùng dữ liệu mẫu vô hại, không chứa khóa thật.
4. Ghi rõ giới hạn: kích thước đầu vào, phân trang, giới hạn tần suất nếu code có khai.
5. Đặt tài liệu đúng chỗ quy ước của dự án; nếu chưa rõ chỗ đặt, đề xuất vị trí trong báo cáo thay vì tự tạo file ở nơi tùy tiện.
