---
description: Giải thích một file/module cho người mới vào dự án
agent: plan
subagent: true
---
Giải thích file/module: $ARGUMENTS

Đường dẫn ưu tiên: $1

1. Đọc toàn bộ file được nêu (chia trang nếu dài) và các file nó import trực tiếp khi cần để hiểu vai trò.
2. Viết giải thích bằng tiếng Việt theo thứ tự: file này làm gì trong hệ thống; các phần chính và quan hệ giữa chúng; luồng dữ liệu/biến trạng thái quan trọng; các điểm cần cẩn thận khi sửa (chặn cứng, giả định ngầm, nơi dễ vỡ).
3. Dẫn chứng bằng tên hàm + số dòng cụ thể, không chép lại toàn bộ mã nguồn.
