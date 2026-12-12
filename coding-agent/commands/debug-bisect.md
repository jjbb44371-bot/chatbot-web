---
description: Tìm điểm gây lỗi bằng cách thu hẹp phạm vi dữ liệu và thay đổi
agent: plan
model: auto
subagent: false
---
Triệu chứng và phạm vi nghi ngờ: $ARGUMENTS

1. Trước khi kết luận, lấy trạng thái hiện tại bằng khối shell sau (nếu bị từ chối duyệt, bỏ qua và làm tiếp phần còn lại):

!`git log --oneline -20`

1. Viết lại kịch bản tái hiện ngắn nhất từ mô tả trong $1 và xác nhận lỗi xuất hiện thật ở kịch bản đó.
2. Thu hẹp theo kiểu chia đôi: dữ liệu một nửa, đoạn mã một nửa — mỗi vòng giữ nửa vẫn còn lỗi, loại nửa sạch.
3. Khi thu hẹp tới nguyên nhân cụ thể, dẫn file:dòng và bằng chứng quan sát được; phân biệt rõ ĐÃ QUAN SÁT với GIẢ THUYẾT trong kết luận.

Nếu $1 không được truyền, hãy tự suy phạm vi hẹp nhất hợp lý từ ngữ cảnh hội thoại và nêu phạm vi đã chọn ở đầu báo cáo.
