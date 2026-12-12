---
name: trich-xuat-du-lieu-web
description: Trích xuất dữ liệu có cấu trúc từ trang web/API công khai bằng webfetch hoặc trình duyệt headless và kiểm chứng dữ liệu trước khi dùng. Dùng khi cần lấy bảng giá, danh sách bài viết, thông số kỹ thuật hoặc dữ liệu từ một URL mà người dùng cung cấp.
---
# Trich Xuat Du Lieu Web

1. Xác nhận URL nguồn và quyền truy cập hợp lệ; ưu tiên `webfetch` cho trang tĩnh, chỉ dùng nhóm `browser_*` khi trang cần JavaScript mới hiện nội dung.
2. Đọc toàn trang một lần với `format: markdown`; xác định đúng vùng chứa dữ liệu (bảng, danh sách thẻ) thay vì chép cả trang.
3. Trích dữ liệu vào cấu trúc rõ ràng (bảng hoặc JSON) theo trường người dùng cần, giữ nguyên đơn vị, dấu phân cách số và URL nguồn của từng mục.
4. Kiểm chứng: đếm số mục trích được so với số mục kỳ vọng nhìn thấy trên trang, kiểm tra ít nhất hai mục bằng cách mở trực tiếp link của chúng, phát hiện mục trùng/rỗng.
5. Không suy diễn trường thiếu: trường không có trên trang ghi "không có trên nguồn", không tự điền từ trí nhớ.
6. Bàn giao kèm: nguồn (URL tuyệt đối từng mục), ngày truy xuất nếu dữ liệu hay đổi, và ghi chú các mục không trích được kèm lý do.
