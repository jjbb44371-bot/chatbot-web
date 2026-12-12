---
description: So sánh benchmark trước/sau một thay đổi bằng cùng điều kiện đo
agent: build
model: auto
subagent: false
---
Đối tượng đo và điều kiện đo chuẩn: $ARGUMENTS

1. Trước khi kết luận, lấy trạng thái hiện tại bằng khối shell sau (nếu bị từ chối duyệt, bỏ qua và làm tiếp phần còn lại):

!`git diff --stat`

1. Đo nền đối tượng trong phạm vi $1 ít nhất ba lần bằng cùng dữ liệu/môi trường, lấy trung vị làm mốc.
2. (Chỉ khi người dùng đã sửa/nhờ sửa thay đổi) đo lại cùng điều kiện; không đổi hai biến cùng lúc rồi kết luận.
3. Báo cáo bảng trước/sau kèm chênh lệch phần trăm, độ lệch giữa các lần đo và kết luận thay đổi có đáng kể không.

Nếu $1 không được truyền, hãy tự suy phạm vi hẹp nhất hợp lý từ ngữ cảnh hội thoại và nêu phạm vi đã chọn ở đầu báo cáo.
