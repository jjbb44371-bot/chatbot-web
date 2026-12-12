---
description: "Rà soát văn bản người dùng: nhất quán ngôn ngữ và thông điệp lỗi"
agent: plan
---
Rà soát văn bản giao diện phạm vi: $ARGUMENTS

1. Đọc các file giao diện được nêu (ưu tiên $1): tìm chuỗi văn bản cứng lẫn ngôn ngữ, thông điệp lỗi lộ mã kỹ thuật, và đoạn ghi chú thừa ngoài quy ước của dự án.
2. Kiểm tra lỗi thân thiện: lỗi người dùng thấy có ngắn gọn, không chứa mã HTTP/JSON gốc/id nội bộ không, và có đường thử lại khi phù hợp không.
3. Đề xuất văn bản thay thế cho từng chỗ, giữ đúng giọng điệu hiện tại của giao diện; chỉ liệt kê trong lượt này.
4. Chú ý các chuỗi bắt buộc giữ nguyên theo quy ước dự án nếu tìm thấy trong file (ví dụ dòng disclaimer dưới ô nhập) — không đề xuất đổi những câu đó.
