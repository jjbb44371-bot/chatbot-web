---
name: quan-ly-branch
description: Quản lý nhánh git an toàn gồm đặt tên, tách việc, cập nhật từ nhánh gốc và xử lý xung đột có kiểm soát. Dùng khi người dùng nhờ tạo nhánh mới, chọn chiến lược nhánh, giải quyết xung đột, hoặc chuẩn bị đưa việc lên nhánh chính.
---
# Quan Ly Branch

1. Kiểm tra trạng thái repo trước khi động vào: nhánh hiện tại, thay đổi chưa commit, lịch sử gần nhất; không tạo/xoá nhánh khi cây làm việc đang bẩn mà chưa rõ phần bẩn thuộc về việc nào.
2. Đặt tên nhánh theo mẫu của dự án nếu có, nếu không dùng dạng `loai/viec-ngan` (ví dụ `fix/login-loop`); một nhánh một việc, không ôm việc sửa lỗi và tính năng trong cùng nhánh.
3. Trước khi bắt đầu việc mới trên nhánh cũ, cập nhật từ nhánh gốc (`fetch` rồi merge/rebase theo quy ước dự án) và chạy kiểm tra nền để biết điểm xuất phát có xanh không.
4. Khi xung đột: đọc cả hai phía xung đột kèm ngữ cảnh, giải quyết nhỏ nhất giữ được ý nghĩa của cả hai thay đổi khi tương thích; phần không tương thích thì dừng và báo người dùng chọn, không đoán.
5. Không force-push, không xoá nhánh gốc (`main`/`master`), không commit thay người dùng khi chưa được nhờ; xoá nhánh phụ chỉ sau khi đã hợp nhất và kiểm tra xanh.
6. Báo cáo cuối: tên nhánh, điểm xuất phát (commit), các xung đột đã gặp và cách giải, lệnh kiểm tra đã chạy trên nhánh.
