---
description: Kiểm tra điều kiện sẵn sàng triển khai của repo hiện tại
agent: plan
model: auto
subagent: false
---
Môi trường/phạm vi triển khai: $ARGUMENTS

1. Trước khi kết luận, lấy trạng thái hiện tại bằng khối shell sau (nếu bị từ chối duyệt, bỏ qua và làm tiếp phần còn lại):

!`git status --short`

1. Kiểm tra trạng thái thay đổi, môi trường/biến cấu hình cần thiết (chỉ tên biến, không in giá trị bí mật) và lệnh cài đặt/chạy chuẩn của dự án.
2. Chạy các kiểm tra không phá huỷ có sẵn (cú pháp, test nhanh, build nếu lệnh đã có) và ghi kết quả từng hạng mục.
3. Lập danh sách chặn triển khai (thiếu biến, test đỏ, file thử nghiệm còn sót) và việc nên làm trước khi phát hành; không tự triển khai thật.

Nếu $1 không được truyền, hãy tự suy phạm vi hẹp nhất hợp lý từ ngữ cảnh hội thoại và nêu phạm vi đã chọn ở đầu báo cáo.
