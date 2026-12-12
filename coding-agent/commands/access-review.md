---
description: Rà soát phân quyền/truy cập của một tính năng
agent: plan
---
Rà soát phân quyền cho tính năng: $ARGUMENTS

1. Tìm mọi route/hàm xử lý của tính năng (ưu tiên $1) và kiểm tra: có bắt đăng nhập không, có lọc theo chủ sở hữu dữ liệu không, guest có đi đường vòng được không.
2. Kiểm tra phía server độc lập với giao diện: gọi API trực tiếp có bỏ qua được quy tắc hiển thị không (ví dụ model ngoài danh sách, thao tác khi chưa đăng nhập).
3. Kiểm tra rò rỉ: dữ liệu trả về có chứa khóa, system prompt, hay dữ liệu của người dùng khác không.
4. Báo cáo theo mức nghiêm trọng kèm file + dòng và cách sửa ngắn; chỉ đọc trong lượt này.
