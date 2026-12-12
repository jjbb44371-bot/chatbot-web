---
name: phan-tich-log
description: Phân tích log thành nhóm lỗi, tần suất và việc nên làm tiếp theo. Dùng khi người dùng đưa log, nhờ tìm nguyên nhân treo/lỗi lặp, hoặc tóm tắt đầu ra dài.
---
# Phân tích log

1. Nêu nguồn log, tổng số dòng và khoảng thời gian bao phủ nếu có mốc thời gian.
2. Gom nhóm theo mẫu lỗi sau khi loại bỏ phần biến thiên (id, đường dẫn cụ thể, số liệu); mỗi nhóm: mẫu rút gọn, số lần, lần đầu và lần cuối xuất hiện.
3. Phân biệt lỗi cần sửa với nhiễu vô hại (kiểm tra sức khỏe, kết nối thử ngắn, quét tự động).
4. Trích dẫn dòng log tiêu biểu cho mỗi nhóm quan trọng; không diễn giải vượt quá bằng chứng.
5. Kết thúc bằng tối đa 3 việc cần làm tiếp theo thứ tự ưu tiên, mỗi việc kèm bằng chứng một dòng log.
