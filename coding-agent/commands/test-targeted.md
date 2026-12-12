---
description: Chạy test mục tiêu cho một file/module và phân loại lỗi đỏ
agent: build
model: auto
subagent: false
---
Phạm vi test (file, thư mục hoặc tên test): $ARGUMENTS

1. Trước khi kết luận, lấy trạng thái hiện tại bằng khối shell sau (nếu bị từ chối duyệt, bỏ qua và làm tiếp phần còn lại):

!`git status --short`

1. Xác định đúng lệnh chạy test cục bộ của dự án từ package.json (ưu tiên script đã có; nếu $1 là đường dẫn file test thì chạy đúng file đó).
2. Chạy lệnh đó với phạm vi đã chốt, giữ nguyên đầu ra quan trọng; không sửa test để cho xanh.
3. Báo cáo gọn: lệnh đã chạy, số đạt/lỗi, và mỗi lỗi gồm filetest + thông điệp cốt lõi + nguyên nhân ngắn + đề xuất bước sửa tiếp theo.

Nếu $1 không được truyền, hãy tự suy phạm vi hẹp nhất hợp lý từ ngữ cảnh hội thoại và nêu phạm vi đã chọn ở đầu báo cáo.
