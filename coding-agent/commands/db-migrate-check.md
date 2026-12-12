---
description: Rà soát thay đổi schema/migration cơ sở dữ liệu
agent: plan
---
Rà soát thay đổi cơ sở dữ liệu trong phạm vi: $ARGUMENTS

1. Đọc các file schema/migration và code truy vấn liên quan thật (đường dẫn ưu tiên: $1).
2. Kiểm tra: migration có chạy ngược được không, có khóa bảng dài khi bảng lớn không, cột mới có giá trị mặc định an toàn cho dữ liệu cũ không, index có cho cột mới thường được lọc không.
3. Kiểm tra code ứng dụng có truy vấn cột/bảng đã đổi ở mọi nơi chưa (grep tên bảng/cột).
4. Báo cáo theo mức: Lỗi dữ liệu / Rủi ro khi chạy thật / Đề xuất cải thiện, kèm file + dòng. Chỉ đọc trong lượt này.
