---
description: Chạy kiểm tra tĩnh hiện có và sửa các lỗi đạt chuẩn đã thống nhất
agent: build
model: auto
subagent: false
---
Phạm vi cần kiểm tra (file/thư mục): $ARGUMENTS

1. Trước khi kết luận, lấy trạng thái hiện tại bằng khối shell sau (nếu bị từ chối duyệt, bỏ qua và làm tiếp phần còn lại):

!`git diff --stat`

1. Tìm lệnh lint/check tĩnh thật của dự án trong package.json cho phạm vi $1; chưa có lệnh thì chạy kiểm tra cú pháp tương đương có sẵn và báo rõ.
2. Chạy lệnh, gom lỗi thành nhóm theo quy tắc, sửa các nhóm an toàn trước (định dạng, biến thừa) và không tắt quy tắc để né lỗi.
3. Chạy lại cùng lệnh, báo cáo số lỗi trước/sau và các lỗi còn lại kèm lý do chưa sửa.

Nếu $1 không được truyền, hãy tự suy phạm vi hẹp nhất hợp lý từ ngữ cảnh hội thoại và nêu phạm vi đã chọn ở đầu báo cáo.
