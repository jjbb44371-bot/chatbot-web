---
description: Tách/refactor một module giữ nguyên hành vi, có lưới kiểm chứng
agent: build
model: auto
subagent: false
---
Module và mục tiêu refactor: $ARGUMENTS

1. Trước khi kết luận, lấy trạng thái hiện tại bằng khối shell sau (nếu bị từ chối duyệt, bỏ qua và làm tiếp phần còn lại):

!`git diff --stat`

1. Đọc module đích và các nơi gọi nó; ghi lại hành vi hiện tại bằng các test/điểm kiểm chứng sẵn có trước khi động vào.
2. Đề xuất ranh giới mới trước khi sửa (file nào, hàm nào đi đâu); thay đổi nhỏ thành từng bước, sau mỗi bước chạy kiểm tra liên quan.
3. Giữ nguyên tên/đường dẫn công khai trừ khi người dùng yêu cầu đổi; nếu bất buộc đổi thì sửa mọi nơi gọi ngay trong cùng lượt và nêu rõ.

Nếu $1 không được truyền, hãy tự suy phạm vi hẹp nhất hợp lý từ ngữ cảnh hội thoại và nêu phạm vi đã chọn ở đầu báo cáo.
