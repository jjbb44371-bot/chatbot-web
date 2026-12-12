---
description: Lập phương án vá nóng cho sự cố đang gấp
agent: plan
model: auto
subagent: false
---
Sự cố và hệ quả hiện tại: $ARGUMENTS

1. Trước khi kết luận, lấy trạng thái hiện tại bằng khối shell sau (nếu bị từ chối duyệt, bỏ qua và làm tiếp phần còn lại):

!`git status --short`

1. Chốt triệu chứng quan sát được từ $1: tính năng nào chết, người dùng nào bị ảnh hưởng, có mất dữ liệu không.
2. Đề xuất bản vá nhỏ nhất chạm ít file nhất, kèm phương án dự phòng (hoàn lại thay đổi nào) và cách kiểm chứng trong thời gian ngắn nhất.
3. Chỉ khi người dùng duyệt phương án mới sửa mã; sau sửa phải chạy kiểm tra liên quan và báo cáo rủi ro còn lại.

Nếu $1 không được truyền, hãy tự suy phạm vi hẹp nhất hợp lý từ ngữ cảnh hội thoại và nêu phạm vi đã chọn ở đầu báo cáo.
