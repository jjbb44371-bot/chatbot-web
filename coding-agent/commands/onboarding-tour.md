---
description: Dẫn chuyến tham quan repo cho người mới hoặc agent mới
agent: plan
model: auto
subagent: false
---
Đích cần nắm (toàn repo hoặc một mảng): $ARGUMENTS

1. Trước khi kết luận, lấy trạng thái hiện tại bằng khối shell sau (nếu bị từ chối duyệt, bỏ qua và làm tiếp phần còn lại):

!`git log --oneline -10`

1. Đọc tài liệu gốc (README/AGENTS) và bản đồ thư mục cấp một của phạm vi $1 trước khi đi sâu.
2. Dẫn theo luồng chạy thật của hệ thống: điểm vào -> xử lý chính -> lưu trữ -> giao diện/đầu ra, mỗi chặng kèm file:dòng tiêu biểu.
3. Kết thúc bằng các lệnh chạy/kiểm tra chuẩn và ba việc nên đọc tiếp theo thứ tự nếu muốn làm sâu mảng này.

Nếu $1 không được truyền, hãy tự suy phạm vi hẹp nhất hợp lý từ ngữ cảnh hội thoại và nêu phạm vi đã chọn ở đầu báo cáo.
