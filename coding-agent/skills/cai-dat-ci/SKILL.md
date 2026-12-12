---
name: cai-dat-ci
description: Thiết lập CI tối thiểu chạy kiểm tra tự động trên mỗi thay đổi và báo lỗi về đúng chỗ cần xử lý. Dùng khi repo chưa có CI, CI hiện hành đang đỏ/trống, hoặc người dùng nhờ thêm bước kiểm tra (lint/type/test/build) vào pipeline.
---
# Cai Dat Ci

1. Đọc lệnh kiểm tra thật của dự án trước (package.json scripts, thư mục test hiện có); CI phải chạy đúng các lệnh đó, không tự chế lệnh kiểm tra mới khi chưa có trong repo.
2. Chọn nền tảng theo dấu vết repo sẵn có (GitHub Actions khi repo ở GitHub, không thêm dịch vụ CI thứ hai); viết pipeline ở thư mục quy ước của nền tảng.
3. Các bước tối thiểu: cài đặt phụ thuộc từ lockfile, chạy kiểm tra cú pháp/type-superset, chạy test suite; cache phụ thuộc nếu nền tảng hỗ trợ và repo có lockfile.
4. Đặt timeout cho toàn job và cho từng bước nặng để job treo không đốt tài nguyên cả ngày; không chạy lệnh phá huỷ hay deploy trong pipeline kiểm tra mặc định.
5. Chạy thử pipeline bằng cách kích hoạt trên một thay đổi nhỏ hoặc lệnh kiểm tra tương đương ở máy hiện tại; ghi lại thời gian job.
6. Báo cáo: file pipeline đã tạo, các bước chạy, thời gian đo được, và cách người xem kết quả lỗi trên giao diện của nền tảng.
