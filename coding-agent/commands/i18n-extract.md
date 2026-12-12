---
description: Tách chuỗi hiển thị sang khóa dịch và kiểm tra chuỗi còn sót
agent: build
model: auto
subagent: false
---
Phạm vi tách chuỗi và ngôn ngữ đích: $ARGUMENTS

1. Trước khi kết luận, lấy trạng thái hiện tại bằng khối shell sau (nếu bị từ chối duyệt, bỏ qua và làm tiếp phần còn lại):

!`git status --short`

1. Quét phạm vi $1 tìm chuỗi hiển thị cứng (không gồm định danh/log nội bộ) và đối chiếu cơ chế dịch hiện có của dự án trước khi thêm khóa mới.
2. Tách chuỗi vào đúng nơi khai báo dịch của dự án theo mẫu sẵn có, giữ nguyên biến nội suy trong chuỗi.
3. Quét lại để báo cáo chuỗi cứng còn sót kèm lý do giữ lại nếu cố ý; chạy kiểm tra liên quan của dự án.

Nếu $1 không được truyền, hãy tự suy phạm vi hẹp nhất hợp lý từ ngữ cảnh hội thoại và nêu phạm vi đã chọn ở đầu báo cáo.
