---
name: viet-script-bao-tri
description: Viết script bảo trì lặp lại được (dọn dẹp, đồng bộ, báo cáo định kỳ) chạy an toàn với chế độ thử và ghi log rõ ràng. Dùng khi người dùng nhờ tự động hoá việc nhàm chán lặp lại, xử lý hàng loạt file/dòng, hoặc tạo tác vụ bảo trì chạy theo lịch.
---
# Viet Script Bao Tri

1. Xác định đầu vào, đầu ra và điều kiện "không được động vào" của script trước khi viết; mặc định chỉ tác động trong thư mục người dùng chỉ định và từ chối đường dẫn nguy hiểm (gốc hệ thống, thư mục bí mật).
2. Script phải có chế độ thử `--dry-run` (hoặc biến môi trường tương đương) in ra việc sẽ làm mà không thay đổi thật; chạy thử trước mọi lần chạy thật đầu tiên.
3. Ghi log từng mục đã xử lý kèm kết quả (đã làm/bỏ qua/lỗi), mã thoát khác 0 khi có lỗi, và dừng ở lỗi đầu tiên nếu lỗi có thể làm hỏng dữ liệu ở các mục sau.
4. Không chứa khóa bí mật trong mã nguồn: đọc khóa từ biến môi trường, và in ra danh sách biến cần đặt trong phần hướng dẫn chạy.
5. Đặt script ở thư mục quy ước của dự án, kèm một đoạn hướng dẫn chạy tối đa 5 dòng (lệnh dry-run, lệnh thật, cách xem log).
6. Tự kiểm chứng bằng một dữ liệu mẫu nhỏ trong thư mục tạm trước khi chạy trên dữ liệu thật; báo cáo số mục đã xử lý ở cả hai chế độ.
