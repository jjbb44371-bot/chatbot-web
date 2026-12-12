---
description: "Kiểm tra sẵn sàng phát hành: test, changelog, phiên bản"
agent: plan
---
Kiểm tra sẵn sàng phát hành cho phạm vi: $ARGUMENTS

1. Xem trạng thái cây làm việc và các thay đổi chưa commit bằng khối shell:

!`git status --short`

2. Đối chiếu: lệnh kiểm tra của dự án có trong package.json không, phiên bản trong package.json so với changelog/release notes gần nhất, còn file tạm/secret.example nào lọt vào danh sách đổi không.
3. Lập bảng PASS/CHƯA ĐẠT cho từng mục: kiểm tra xanh, tài liệu cập nhật, phiên bản đã tăng đúng quy ước, không còn thay đổi dở dang.
4. Chỉ đọc và báo cáo trong lượt này; không tự tăng phiên bản hay tạo tag khi chưa được duyệt.
