---
name: chuan-hoa-bien-luat
description: Chuẩn hoá tên biến/hàm/đường dẫn theo quy ước sẵn có của dự án khi đổi tên. Dùng khi người dùng nhờ đổi tên một định danh, thống nhất cách đặt tên, hoặc sửa đường dẫn import.
---
# Chuẩn hoá đặt tên (biến/luật)

"Luật" ở đây là quy ước sẵn có của dự án được đọc từ code hiện tại (đặt tên hàm, biến, file, hằng số), không phải luật bên ngoài tự áp đặt.

1. Trước khi đổi, grep toàn bộ định danh cũ trong workspace để biết mọi nơi dùng; đổi tên phải đổi hết cùng lúc, kể cả chuỗi tham chiếu và tài liệu liên quan trong phạm vi được giao.
2. Theo đúng quy ước đang có của file/thư mục đó: camelCase cho biến/hàm JS thông thường, hằng số viết hoa nếu file hiện có dùng vậy, tên file và khóa trong frontmatter giữ nguyên dạng hệ thống đang nhận.
3. Không đổi tên API công khai, trường dữ liệu lưu trữ, hay khóa cấu hình khi chưa được yêu cầu — những chỗ đó có thể có dữ liệu cũ phụ thuộc.
4. Sau đổi tên, chạy kiểm tra của dự án (`npm run check` hoặc test liên quan) và grep lại tên cũ để sót bằng chứng bằng 0.
5. Tiếng Việt trong tên biến/hàm mới: tránh dấu; dùng không dấu nhất quán với phần còn lại của code.
