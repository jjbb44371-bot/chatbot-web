---
description: Soạn ghi chú phát hành từ thay đổi kể từ mốc đã chọn
agent: plan
model: auto
subagent: false
---
Phạm vi/mốc phát hành: $ARGUMENTS

1. Trước khi kết luận, lấy trạng thái hiện tại bằng khối shell sau (nếu bị từ chối duyệt, bỏ qua và làm tiếp phần còn lại):

!`git log --oneline -20`

1. Liệt kê các thay đổi trong phạm vi từ lịch sử git/log và trạng thái hiện tại; gộp các thay đổi vặt cùng một tính năng thành một mục người dùng hiểu được.
2. Viết ghi chú theo nhóm: tính năng mới, sửa lỗi, thay đổi quan trọng cần biết; mỗi mục một câu, nêu hệ quả với người dùng cuối thay vì tên hàm nội bộ.
3. Đánh dấu mục chứa thay đổi phá vỡ tương thích (đổi định dạng dữ liệu/cấu hình) ở đầu ghi chú.

Nếu $1 không được truyền, hãy tự suy phạm vi hẹp nhất hợp lý từ ngữ cảnh hội thoại và nêu phạm vi đã chọn ở đầu báo cáo.
