# Mẫu đầu ra trích xuất dữ liệu web

Mỗi mục ghi một dòng/bản ghi gồm các trường: tên/tiêu đề, giá trị chính, đơn vị, URL gốc tuyệt đối (không rút gọn), ngày truy xuất nếu dữ liệu hay thay đổi.

| STT | Tên | Giá trị | Đơn vị | URL nguồn |
|---|---|---|---|---|
| 1 | ... | ... | ... | https://... |

Kiểm chứng bắt buộc trước khi bàn giao:

- Số mục trích được bằng số mục nhìn thấy trên nguồn (ghi rõ hai con số nếu lệch).
- Ít nhất hai mục mở lại trực tiếp từ URL gốc và khớp nội dung đã trích.
- Không còn mục trùng tên+URL, mục rỗng toàn bộ, hay giá trị bị cắt giữa chừng vì giới hạn độ dài đầu ra.
- Trường thiếu trên nguồn ghi "không có trên nguồn", không điền suy đoán.
