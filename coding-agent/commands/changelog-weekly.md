---
description: Tổng hợp changelog tuần từ lịch sử thay đổi
agent: plan
model: auto
subagent: false
---
Khoảng thời gian/phạm vi tổng hợp: $ARGUMENTS

1. Trước khi kết luận, lấy trạng thái hiện tại bằng khối shell sau (nếu bị từ chối duyệt, bỏ qua và làm tiếp phần còn lại):

!`git log --oneline -30`

1. Thu thập thay đổi trong khoảng đã nêu từ lịch sử và diff hiện tại; bỏ các thay đổi thuần nội bộ không ảnh hưởng người dùng.
2. Gom theo tính năng/sửa lỗi, viết lại bằng ngôn ngữ người dùng cuối (một mục một câu, không tên hàm nội bộ).
3. Đánh dấu mục phá vỡ tương thích ở đầu bảng tổng hợp; nếu thiếu dữ liệu lịch sử thì nói rõ khoảng đã tổng hợp được.

Nếu $1 không được truyền, hãy tự suy phạm vi hẹp nhất hợp lý từ ngữ cảnh hội thoại và nêu phạm vi đã chọn ở đầu báo cáo.
