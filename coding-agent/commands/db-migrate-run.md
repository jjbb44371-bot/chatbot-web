---
description: Kiểm tra và chuẩn bị chạy migrate cơ sở dữ liệu an toàn
agent: build
model: auto
subagent: false
---
Migrate/phạm vi cần kiểm tra: $ARGUMENTS

1. Trước khi kết luận, lấy trạng thái hiện tại bằng khối shell sau (nếu bị từ chối duyệt, bỏ qua và làm tiếp phần còn lại):

!`git status --short`

1. Đọc các file migrate trong phạm vi $1 và mã gọi chúng; xác định trạng thái dữ liệu hiện tại và điều kiện dừng an toàn.
2. Rà tính đảo ngược (cách quay lại), khoá bảng thời gian dài, và dữ liệu sẽ mất mát nếu có; nêu rõ trước khi chạy thật.
3. Chạy migrate chỉ bằng lệnh/mã sẵn có của dự án trong phạm vi được duyệt; sau đó kiểm tra lại trạng thái và báo cáo kết quả cùng cách quay lại nếu cần.

Nếu $1 không được truyền, hãy tự suy phạm vi hẹp nhất hợp lý từ ngữ cảnh hội thoại và nêu phạm vi đã chọn ở đầu báo cáo.
