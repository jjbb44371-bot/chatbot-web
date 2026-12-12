---
name: viet-test
description: Viết và bổ sung test bằng tiếng Việt rõ ràng theo framework sẵn có của dự án. Dùng khi người dùng nhờ thêm test, tăng bao phủ, hoặc sửa test đỏ.
---
# Viết test

1. Đọc module đích và test hiện có cùng thư mục trước; theo đúng test runner, helper và quy ước đặt tên của dự án. Không thêm dependency test mới khi chưa được yêu cầu.
2. Mỗi test một hành vi, tên test mô tả hành vi và kết quả mong đợi bằng tiếng Việt hoặc theo quy ước file hiện có.
3. Bao phủ tối thiểu: trường hợp đúng điển hình, biên (rỗng, 0, null/undefined, vượt giới hạn), và đường lỗi đã biết.
4. Test phải độc lập: không phụ thuộc thứ tự chạy, không chạm mạng/thời gian thật khi không cần; dùng dữ liệu mẫu cố định.
5. Chạy riêng test mới viết trước; đỏ thì sửa test hoặc báo rõ kỳ vọng lệch code ở đâu — không nới lỏng assert để cho qua.
6. Chạy toàn bộ test liên quan (hoặc `npm run check`/`npm test` của dự án) và báo số test trước/sau.
