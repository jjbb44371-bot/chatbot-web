---
name: viet-test-node
description: Viết test Node.js bằng node:test và node:assert theo quy ước sẵn có của dự án, không thêm framework mới. Dùng khi người dùng nhờ thêm test cho module Node, sửa test đỏ, hoặc tăng bao phủ cho một hàm/dịch vụ mới.
---
# Viet Test Node

1. Đọc test hiện có cùng thư mục và lệnh test của dự án trước; theo đúng runner (node:test mặc định ở đây), cách đặt tên file, helper và thư mục fixtures sẵn có.
2. Import bằng ESM, kiểm tra đường import có đuôi `.js` như quy ước server-side của dự án; không thêm dependency test mới khi chưa được yêu cầu.
3. Mỗi test một hành vi với tên mô tả hành vi và kết quả kỳ vọng; cấu trúc Arrange-Act-Assert; một assert chính mỗi test trừ khi hành vi thật sự cần nhiều khẳng định gắn chặt.
4. Bao phủ tối thiểu: đường đúng điển hình, biên (rỗng, 0, giá trị lớn, thiếu trường), và đường lỗi đã biết của module.
5. Test độc lập và xác định: không phụ thuộc thứ tự chạy, không gọi mạng/thời gian thật khi không cần, dữ liệu mẫu cố định, dọn trạng thái dùng chung sau test.
6. Khi test đỏ, phân biệt lỗi ở test và lỗi ở mã bằng cách đọc đầu ra assert: sửa test nếu kỳ vọng viết sai, báo rõ mã lệch đặc tả nếu kỳ vọng đúng — không nới lỏng assert để cho qua. Chạy riêng file test mới rồi chạy tập liên quan, báo số test trước/sau.
