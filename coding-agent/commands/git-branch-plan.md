---
description: Lập kế hoạch nhánh và thứ tự hợp nhất cho một việc
agent: plan
model: auto
subagent: false
---
Tên việc và nhánh gốc mong muốn: $ARGUMENTS

1. Trước khi kết luận, lấy trạng thái hiện tại bằng khối shell sau (nếu bị từ chối duyệt, bỏ qua và làm tiếp phần còn lại):

!`git status --short`

1. Kiểm tra trạng thái repo, nhánh hiện tại và các nhánh đang mở liên quan tới phạm vi $1.
2. Đề xuất: tên nhánh theo quy ước dự án, điểm xuất phát, chuỗi bước việc, điểm kiểm chứng trước khi hợp nhất, và cách giải quyết xung đột dự kiến.
3. Chỉ tạo nhánh thật khi người dùng xác nhận phương án; không tự commit/force-push/xoá nhánh.

Nếu $1 không được truyền, hãy tự suy phạm vi hẹp nhất hợp lý từ ngữ cảnh hội thoại và nêu phạm vi đã chọn ở đầu báo cáo.
