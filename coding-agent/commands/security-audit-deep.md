---
description: Rà soát bảo mật theo đường đi của dữ liệu nhạy cảm
agent: plan
model: auto
subagent: false
---
Phạm vi rà soát: $ARGUMENTS

1. Trước khi kết luận, lấy trạng thái hiện tại bằng khối shell sau (nếu bị từ chối duyệt, bỏ qua và làm tiếp phần còn lại):

!`git diff --stat`

1. Vẽ đường đi ngắn của dữ liệu nhạy cảm trong phạm vi $1 (đầu vào -> xử lý -> lưu/trả ra) và liệt kê các điểm chạm quyền/khoá.
2. Kiểm tra: lộ khoá qua log/lỗi/UI, kiểm tra quyền ở máy chủ (không chỉ nút ẩn ở giao diện), chống giả mạo đầu vào ở biên, và giới hạn kích thước/thời gian.
3. Mỗi phát hiện ghi file:dòng, mức độ, kịch bản khai thác ngắn và cách sửa tối thiểu; không tự khai thác thật trên hệ thống không thuộc phạm vi được phép.

Nếu $1 không được truyền, hãy tự suy phạm vi hẹp nhất hợp lý từ ngữ cảnh hội thoại và nêu phạm vi đã chọn ở đầu báo cáo.
