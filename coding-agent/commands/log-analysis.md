---
description: "Phân tích log: gom nhóm lỗi và tìm mẫu lặp"
agent: plan
---
Phân tích log theo yêu cầu: $ARGUMENTS

1. Đọc nguồn log được chỉ định (ưu tiên đường dẫn trong $1); nêu tổng số dòng, khoảng thời gian bao phủ nếu log có mốc thời gian.
2. Gom lỗi theo mẫu (bỏ qua số id/đường dẫn cụ thể khi gom nhóm): mỗi nhóm gồm mẫu rút gọn, số lần xuất hiện, lần đầu/cuối thấy.
3. Chỉ ra nhóm nào là lỗi thật cần sửa, nhóm nào là nhiễu vô hại (ví dụ kiểm tra sức khỏe, client rời mạng).
4. Kết thúc bằng 3 việc nên làm tiếp theo thứ tự ưu tiên kèm bằng chứng dòng log cụ thể.
