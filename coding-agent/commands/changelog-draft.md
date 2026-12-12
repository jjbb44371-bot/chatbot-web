---
description: Soạn bản nháp changelog từ các thay đổi gần đây
agent: build
---
Soạn nháp changelog cho phạm vi: $ARGUMENTS

Lấy bằng chứng thay đổi thật:

!`git log --oneline -20`

1. Đối chiếu thêm diff chưa commit nếu có ý nghĩa (`git diff --stat`) — ghi rõ nháp dựa trên commit, thay đổi chưa commit, hay cả hai.
2. Viết mục changelog giữ đúng định dạng file hiện có (đọc file changelog trước nếu tồn tại); nhóm theo Thêm / Sửa / Xóa / Nội bộ, mỗi mục một dòng cho người đọc cuối hiểu được, không chép nguyên văn thông điệp commit kỹ thuật.
3. Đánh dấu mục nào là suy luận từ tên commit chưa đọc code, để người duyệt kiểm chứng trước khi công bố.
