---
description: Rà soát truy cập giao diện theo các lỗi thường gặp
agent: plan
model: auto
subagent: false
---
Trang/thành phần cần rà: $ARGUMENTS

1. Trước khi kết luận, lấy trạng thái hiện tại bằng khối shell sau (nếu bị từ chối duyệt, bỏ qua và làm tiếp phần còn lại):

!`git diff --stat`

1. Đọc markup của phạm vi $1 và kiểm tra: nhãn cho ô nhập, thứ tự tab logic, tương phản chữ/nền, aria-label cho nút icon.
2. Kiểm tra thao tác chỉ-bàn-phím cho luồng chính và thông báo lỗi có gắn được với ô nhập liên quan không.
3. Mỗi phát hiện ghi vị trí, mức độ chặn thao tác và cách sửa nhỏ nhất; tách phát hiện đã xác nhận trong mã với việc cần kiểm chứng bằng đọc màn hình thật.

Nếu $1 không được truyền, hãy tự suy phạm vi hẹp nhất hợp lý từ ngữ cảnh hội thoại và nêu phạm vi đã chọn ở đầu báo cáo.
