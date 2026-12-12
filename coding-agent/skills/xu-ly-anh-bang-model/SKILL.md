---
name: xu-ly-anh-bang-model
description: Xử lý ảnh bằng model thị giác gồm chọn model có năng lực ảnh, gửi ảnh đúng cách và đối chiếu kết quả bằng đo lường. Dùng khi cần mô tả/đọc chữ/OCR một ảnh, phân tích ảnh chụp màn hình, hoặc kiểm tra ảnh đầu ra của giao diện bằng mắt máy.
---
# Xu Ly Anh Bang Model

1. Xác nhận lượt hiện tại có model xem được ảnh (metadata vision từ catalog hoặc model đã probe có ảnh); nếu không có, dừng và báo rõ cần chuyển sang model thị giác thay vì gửi ảnh vào model chữ.
2. Thu hẹp ảnh trước khi gửi: cắt vùng chứa nội dung cần đọc, giảm kích thước vừa đủ đọc (trang dự án thu ảnh tối đa khoảng 1568px), không gửi cả trang có nhiều vùng không liên quan.
3. Đặt câu hỏi rất cụ thể theo ảnh: đọc nguyên văn đoạn chữ, liệt kê phần tử theo vị trí, hay trả lời đúng/sai một khẳng định; tránh hỏi chung chung "ảnh này sao" khi cần nội dung dùng tiếp.
4. Đối chiếu kết quả bằng nguồn khác khi có thể: chữ đọc từ ảnh phải khớp tập tin nguồn hoặc chạy lại bằng `read` trên ảnh gốc; số/ký tự dễ nhầm (0/O, 1/l) cần kiểm tra hai lần với cách hỏi khác.
5. Với việc hàng loạt, chia ảnh thành lô nhỏ, mỗi lô một câu hỏi tự chứa; tổng hợp kết quả kèm tên file nguồn của từng ảnh.
6. Báo cáo ghi rõ ảnh nào đọc được/chưa đọc được, phần không chắc chắn trong kết quả đọc, và model đã dùng; không khẳng định nội dung ảnh ở phần bị mờ/cắt.
