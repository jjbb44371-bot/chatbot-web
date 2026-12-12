---
description: Đo hiệu năng theo ngân sách đã đặt và chỉ ra khâu vượt ngân sách
agent: build
model: auto
subagent: false
---
Tác vụ và ngân sách mong muốn: $ARGUMENTS

1. Trước khi kết luận, lấy trạng thái hiện tại bằng khối shell sau (nếu bị từ chối duyệt, bỏ qua và làm tiếp phần còn lại):

!`git status --short`

1. Chốt ngân sách đo được cho phạm vi $1 (thời gian, kích thước đầu ra, số lần gọi) và đo nền trước mọi thay đổi.
2. Định vị khâu vượt ngân sách bằng số đo từng đoạn; chỉ tối ưu khâu đó, giữ nguyên hành vi kết quả.
3. Đo lại cùng điều kiện và báo cáo bảng trước/sau; nếu vẫn vượt thì nêu nguyên nhân còn lại thay vì tối ưu mù.

Nếu $1 không được truyền, hãy tự suy phạm vi hẹp nhất hợp lý từ ngữ cảnh hội thoại và nêu phạm vi đã chọn ở đầu báo cáo.
