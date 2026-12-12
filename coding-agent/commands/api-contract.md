---
description: Kiểm tra hợp đồng API giữa client và server
agent: plan
---
Kiểm tra hợp đồng API cho phạm vi: $ARGUMENTS

1. Đối chiếu từng lượt gọi phía client (fetch/URL, tên trường gửi lên) với route phía server thật: phương thức, đường dẫn, tên trường, kiểu dữ liệu, mã lỗi kỳ vọng.
2. Liệt kê lệch lạc: trường client gửi mà server bỏ qua, trường server trả mà client không đọc, tên đặt không nhất quán (camelCase/snake_case), mã lỗi client xử lý khác server trả.
3. Ưu tiên kiểm tra các route được nêu trong $1 trước.
4. Báo cáo dạng bảng: điểm gọi — kỳ vọng — thực tế — cần sửa ở phía nào. Chỉ đọc trong lượt này.
