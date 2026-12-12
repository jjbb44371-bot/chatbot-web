---
description: Thẩm định thiết kế API (đường/hàm công khai) trước khi cài đặt
agent: plan
model: auto
subagent: false
---
API/module cần thẩm định: $ARGUMENTS

1. Trước khi kết luận, lấy trạng thái hiện tại bằng khối shell sau (nếu bị từ chối duyệt, bỏ qua và làm tiếp phần còn lại):

!`git status --short`

1. Đọc các định nghĩa công khai hiện có gần nhất với phạm vi $1 để theo khuôn đặt tên, tham số, kiểu trả về và lỗi đã có của dự án.
2. Đối chiếu đề xuất theo: ranh giới trách nhiệm, tên gọi rõ ý, đầu vào biên, khuôn lỗi thống nhất và khả năng kiểm chứng bằng test.
3. Trả phương án đề xuất kèm phương án thay thế ngắn (đánh đổi khác nhau) và khuyến nghị một phương án kèm lý do.

Nếu $1 không được truyền, hãy tự suy phạm vi hẹp nhất hợp lý từ ngữ cảnh hội thoại và nêu phạm vi đã chọn ở đầu báo cáo.
