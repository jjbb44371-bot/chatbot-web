---
name: tu-dong-hoa-tac-vu-lap
description: Thiết lập tác vụ lặp lại theo lịch (cron/scheduler của dự án nếu có) với phạm vi, đầu ra và cách dừng rõ ràng. Dùng khi người dùng nhờ việc chạy định kỳ như báo cáo sáng, dọn dẹp tuần, hoặc nhắc/kiểm tra theo giờ cố định.
---
# Tu Dong Hoa Tac Vu Lap

1. Xác nhận cơ chế lịch thật của dự án trước khi hứa: tìm bộ hẹn giờ/scheduler hiện có trong mã và tài liệu; cơ chế không tồn tại thì dừng ở đề xuất phương án, không giả vờ đã tạo được lịch.
2. Ghi rõ năm thành phần của tác vụ: lịch chạy (giờ/múi giờ), việc làm tự chứa (đủ ngữ cảnh để lượt chạy độc lập hiểu đúng), đầu ra gửi về đâu, điều kiện dừng/huỷ, và xác nhận của người dùng với tác vụ thay đổi trạng thái.
3. Đặt tác vụ ở phiên/đích riêng tách biệt hội thoại hiện tại nếu cơ chế hỗ trợ, mỗi lần chạy là tự chứa; không dựa vào trí nhớ hội thoại đang mở.
4. Kiểm tra tại thời điểm tạo: chạy thử đúng một lần (hoặc mô phỏng lần chạy gần nhất) và quan sát đầu ra thật trước khi kết luận lịch đã đúng.
5. Tránh lịch dày vô nghĩa và trùng giờ nặng với tác vụ khác; ghi rõ múi giờ để người dùng không lệch khi đổi thiết bị/khu vực.
6. Báo cáo cuối gồm: lịch đã đặt, nội dung tác vụ nguyên văn, kênh nhận đầu ra, cách tạm dừng/xoá, và kết quả lần chạy thử.
