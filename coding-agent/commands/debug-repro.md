---
description: Khôi phục (reproduce) một lỗi và thu hẹp nguyên nhân
agent: build
---
Điều tra lỗi: $ARGUMENTS

Quy trình bắt buộc:
1. Viết lại triệu chứng thành các bước tái hiện tối thiểu từ mô tả; nếu thiếu thông tin quyết định, nêu đúng câu hỏi cần trả lời thay vì đoán.
2. Thu hẹp bằng bằng chứng: đọc code trên đường đi của lỗi, thêm log tạm khi cần (xóa log tạm trước khi báo cáo xong).
3. Phân biệt rõ ba tầng: đã chạy và quan sát thấy / đọc thấy trong code / giả thuyết chưa kiểm chứng.
4. Nếu tái hiện được và nguyên nhân rõ trong phạm vi $1, sửa tối thiểu rồi chạy lại đúng kịch bản tái hiện; báo kết quả trước/sau kèm file đã đổi. Nếu chưa tái hiện được, báo cáo những gì đã loại trừ và bước kiểm tra tiếp theo cụ thể nhất.
