---
name: kiem-thu-api
description: Kiểm thử API bằng các trường hợp biên và đường lỗi có hệ thống. Dùng khi người dùng nhờ test một endpoint, viết bộ kiểm thử API, hoặc xác minh hợp đồng client-server.
---
# Kiểm thử API

1. Xác định đường dẫn, phương thức, xác thực và thân truy vấn từ route thật phía server — không test theo tài liệu trí nhớ.
2. Trường hợp bao phủ tối thiểu: thành công điển hình, thiếu trường bắt buộc, sai kiểu dữ liệu, vượt giới hạn kích thước, chưa đăng nhập (nếu có phân quyền), truy cập dữ liệu người khác (nếu có chủ sở hữu).
3. Mỗi trường hợp nêu: đầu vào, kỳ vọng (mã trạng thái + dấu hiệu trong phản hồi), kết quả thực tế.
4. Dùng dữ liệu mẫu vô hại; không dùng khóa thật trong ví dụ hay log kiểm thử.
5. Báo cáo bảng trường hợp PASS/FAIL; FAIL thì chỉ rõ lệch ở phía client hay server.
6. Chạy kiểm thử bằng script có sẵn của dự án nếu có; nếu viết script mới, đặt ở thư mục test quy ước và nêu cách chạy lại.
