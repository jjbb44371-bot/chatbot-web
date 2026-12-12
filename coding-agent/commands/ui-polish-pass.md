---
description: Rà soát và tinh chỉnh giao diện ở các trạng thái và bề ngang
agent: build
model: auto
subagent: false
---
Trang/thành phần cần tinh chỉnh: $ARGUMENTS

1. Trước khi kết luận, lấy trạng thái hiện tại bằng khối shell sau (nếu bị từ chối duyệt, bỏ qua và làm tiếp phần còn lại):

!`git diff --stat`

1. Đọc cấu trúc trang và token giao diện hiện có của phạm vi $1; giữ phong cách dự án, không thêm thư viện/thư mục phong cách mới.
2. Kiểm tra bốn trạng thái: mặc định, tương tác, đang tải, lỗi/rỗng; và hai bề ngang điện thoại + desktop cho mục tràn/kẹt chữ.
3. Sửa nhỏ nhất đạt hiệu quả; đảm bảo nút icon có nhãn truy cập và vùng bấm đủ lớn trên điện thoại.

Nếu $1 không được truyền, hãy tự suy phạm vi hẹp nhất hợp lý từ ngữ cảnh hội thoại và nêu phạm vi đã chọn ở đầu báo cáo.
