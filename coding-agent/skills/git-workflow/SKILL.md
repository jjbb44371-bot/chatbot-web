---
name: git-workflow
description: Hướng dẫn quy trình Git an toàn cho dự án (nhánh, commit, kiểm tra trước khi hợp nhất). Dùng khi người dùng nhờ làm việc với Git, chuẩn bị commit, xử lý xung đột hoặc rà soát thay đổi chưa commit.
---
# Quy trình Git an toàn

1. Trước khi đụng vào Git, chạy `git status` và `git diff --stat` để biết cây làm việc đang bẩn ở đâu; không bao giờ bắt đầu bằng `git add .` mù quáng.
2. Đọc diff thật trước khi commit: mỗi file đổi phải giải thích được bằng một câu. File lạ (tạm, biên dịch, bí mật mẫu) thì dừng lại hỏi thay vì commit theo.
3. Một commit = một ý. Tách thay đổi code, test, tài liệu, cấu hình thành các commit riêng khi chúng không liên quan.
4. Thông điệp commit theo Conventional Commits: `<type>(<scope>): <mô tả ngắn>`, thân thư nêu lý do và cách đã kiểm tra.
5. Không dùng `git commit --amend`, `git reset --hard`, `git push --force` lên nhánh dùng chung khi chưa có xác nhận rõ ràng của người dùng.
6. Trước khi kết thúc lượt có sửa Git, báo cáo các lệnh đã chạy và trạng thái còn lại bằng `git status --short`.

Khi xung đột hợp nhất: đọc cả hai phía xung đột, giữ phần nào giải thích được, sửa xong chạy kiểm tra của dự án rồi mới đánh dấu hết xung đột.
