---
description: Cập nhật tài liệu/README cho khớp mã hiện tại
agent: build
model: auto
subagent: false
---
Trang/file tài liệu và phạm vi cần cập nhật: $ARGUMENTS

1. Trước khi kết luận, lấy trạng thái hiện tại bằng khối shell sau (nếu bị từ chối duyệt, bỏ qua và làm tiếp phần còn lại):

!`git status --short`

1. Đọc cả mã thật lẫn tài liệu hiện tại của phạm vi $1 trước khi viết; đoạn nào tài liệu đã đúng thì giữ nguyên, không viết lại cho dài thêm.
2. Sửa các đoạn sai/lỗi thời bằng trích sự thật từ mã (tên hàm, lệnh, biến môi trường); không ghi khóa thật hay thông tin nội bộ nhạy cảm vào tài liệu.
3. Kiểm tra đường dẫn lệnh trong tài liệu vừa sửa có tồn tại thật không; báo cáo danh sách đoạn đã đổi.

Nếu $1 không được truyền, hãy tự suy phạm vi hẹp nhất hợp lý từ ngữ cảnh hội thoại và nêu phạm vi đã chọn ở đầu báo cáo.
