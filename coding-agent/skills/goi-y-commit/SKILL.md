---
name: goi-y-commit
description: Soạn thông điệp commit từ diff thật theo Conventional Commits. Dùng khi người dùng nhờ viết message, chuẩn bị commit, hoặc muốn tách thay đổi thành nhiều commit.
---
# Gợi ý thông điệp commit

1. Đọc diff thật (`git diff --stat`, `git diff --cached --stat`, và diff chi tiết khi cần) trước khi viết bất kỳ chữ nào.
2. Nếu có phần đã staged, ưu tiên gợi ý cho staged và nói rõ phạm vi đó.
3. Mỗi gợi ý: tiêu đề `<type>(<scope>): <mô tả>` (feat/fix/docs/test/refactor/chore), thân thư ngắn gồm lý do đổi và cách đã kiểm tra.
4. Thay đổi gồm nhiều ý không liên quan thì đề nghị tách commit theo nhóm file, mỗi nhóm một gợi ý riêng.
5. Chỉ gợi ý, không tự commit khi chưa được yêu cầu. Không khẳng định đã kiểm tra nếu chưa chạy kiểm tra nào.
