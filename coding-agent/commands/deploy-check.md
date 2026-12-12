---
description: Kiểm tra trước triển khai thật của dự án
agent: plan
---
Kiểm tra trước triển khai cho phạm vi: $ARGUMENTS

1. Đối chiếu cấu hình: biến môi trường bắt buộc đã có trong file mẫu (`.env.example`) chưa, giá trị bí mật có bị commit không, cổng bind và HOST có đúng ý định triển khai không.
2. Kiểm tra lệnh chạy thật và lệnh kiểm tra cú pháp của dự án có tồn tại trong package.json không (`npm run check`); chạy kiểm tra cú pháp bằng khối shell nếu được duyệt:

!`npm run check`

3. Liệt kê việc còn thiếu trước khi mở ra ngoài: CORS còn mở không, TLS/reverse proxy đã có chưa, đăng nhập có bắt buộc cho các tính năng dữ liệu không.
4. Báo PASS/CHƯA theo từng mục, không tự triển khai trong lượt này.
