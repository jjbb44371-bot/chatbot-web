---
description: Rà soát diff hiện tại theo mức độ rủi ro thay đổi
agent: plan
model: auto
subagent: false
---
Đối tượng cần rà (file/nhánh/phạm vi): $ARGUMENTS

1. Trước khi kết luận, lấy trạng thái hiện tại bằng khối shell sau (nếu bị từ chối duyệt, bỏ qua và làm tiếp phần còn lại):

!`git diff --stat`

1. Lấy diff/mạng thay đổi của phạm vi; nếu không lấy được bằng shell được duyệt thì đọc trực tiếp các file liên quan thay thế.
2. Rà theo thứ tự: đúng đặc tả, an toàn dữ liệu/quyền, trường hợp biên, rồi mới tới phong cách. Mỗi nhận xét phải dẫn file và dòng cụ thể.
3. Xếp nhận xét thành chặn bàn giao / nên sửa / ghi chú, kèm đề xuất sửa tối thiểu; kết luận một câu đầu báo cáo là đạt hay chưa đạt.

Nếu $1 không được truyền, hãy tự suy phạm vi hẹp nhất hợp lý từ ngữ cảnh hội thoại và nêu phạm vi đã chọn ở đầu báo cáo.
