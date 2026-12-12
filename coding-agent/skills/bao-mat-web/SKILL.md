---
name: bao-mat-web
description: "Rà soát bảo mật web theo các giới hạn cứng: bí mật, phân quyền, đầu vào và SSRF. Dùng khi người dùng nhờ kiểm tra bảo mật, audit một tính năng mở ra ngoài, hoặc trước khi triển khai thật."
---
# Bảo mật web

Nguyên tắc: bí mật chỉ ở phía máy chủ; kiểm chứng đầu vào và phân quyền ở máy chủ là nguồn sự thật, giao diện chỉ là tiện ích.

1. Bí mật: tìm khóa API, token, mật khẩu, system prompt trong frontend, log, file mẫu và thông điệp lỗi. Giá trị thật không bao giờ xuất hiện ở client.
2. Phân quyền: mọi tính năng dữ liệu có bắt đăng nhập không; dữ liệu có lọc theo chủ sở hữu không; gọi API trực tiếp có bỏ qua được kiểm tra của giao diện không.
3. Đầu vào: kiểm chứng kiểu/giới hạn ở server cho mọi trường; đường dẫn file sau chuẩn hóa (realpath) phải nằm trong vùng cho phép, chặn `../` và symlink thoát.
4. Lệnh và URL ngoài: lệnh shell qua cổng quyền, không mẫu tải-về-rồi-chạy; URL do người dùng cấp chặn địa chỉ riêng/nội bộ (SSRF), kể cả sau chuyển hướng.
5. Lỗi trả về: không lộ mã nội bộ, JSON gốc, id phiên hay chi tiết nhà cung cấp; thông điệp cho người dùng ngắn gọn, chi tiết chỉ ở log server.
6. Báo cáo theo mức nghiêm trọng kèm file + dòng và cách sửa ngắn. Mặc định chỉ đọc.
