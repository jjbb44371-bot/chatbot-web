---
name: chuan-hoa-api-error
description: Chuẩn hoá định dạng lỗi API của dự án thành một cấu trúc nhất quán, ngắn gọn và không lộ chi tiết nội bộ. Dùng khi các endpoint trả lỗi mỗi kiểu một khác, khi thêm endpoint mới, hoặc khi rà soát lỗi hiển thị cho người dùng cuối.
---
# Chuan Hoa Api Error

1. Lập bảng lỗi hiện có bằng cách đọc mã xử lý lỗi của từng endpoint và ghi: mã trạng thái, thân lỗi hiện tại, trường hợp nào kích hoạt.
2. Chọn một khuôn lỗi duy nhất cho dự án (ví dụ `{ code, message }` ngắn thân thiện với người dùng cuối) và ánh xạ mọi lỗi nội bộ vào khuôn đó; chi tiết kỹ thuật chỉ ở log máy chủ.
3. Phân loại nhất quán: đầu vào sai `400`, chưa đăng nhập `401`, không đủ quyền `403`, không tìm thấy `404`, xung đột trạng thái `409`, quá tải `429`, lỗi máy chủ `500` chung chung.
4. Mã `code` ổn định dạng máy đọc (snake_case) và `message` ngắn bằng tiếng Việt cho người dùng cuối; không nhúng mã trạng thái HTTP, tên hàm nội bộ, đường dẫn hay dữ liệu upstream thô vào message.
5. Áp khuôn cho cả đường thành công của các endpoint thuộc phạm vi được nhờ, giữ nguyên dữ liệu thành công hiện hành để không phá khách hàng cũ.
6. Viết/bổ sung test cho mỗi lớp lỗi đã đổi khuôn: ít nhất một trường hợp đầu vào sai và một trường hợp chưa đăng nhập (nếu endpoint yêu cầu), và chạy kiểm tra liên quan.
