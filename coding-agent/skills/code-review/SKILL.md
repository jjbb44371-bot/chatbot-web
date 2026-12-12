---
name: code-review
description: Rà soát code theo mức nghiêm trọng kèm file và dòng cụ thể. Dùng khi người dùng nhờ review, audit, kiểm tra chất lượng một module hoặc trước khi hợp nhất thay đổi.
---
# Rà soát code

1. Chỉ báo cáo những gì đọc thấy trong code thật; trích dẫn file + số dòng cho mọi nhận định.
2. Sắp xếp theo mức nghiêm trọng: lỗi đúng > rủi ro bảo mật/độ tin cậy > thiếu test > khó bảo trì > gợi ý tối ưu.
3. Mỗi mục gồm: hiện tượng, tình huống kích hoạt, ảnh hưởng, và hướng sửa ngắn gọn. Không liệt kê lỗi tưởng tượng không có đường kích hoạt.
4. Kiểm tra kèm: đầu vào chưa kiểm chứng, rò rỉ bí mật qua log/lỗi, đường dẫn thoát vùng cho phép, ngoại lệ bị nuốt.
5. Kết thúc bằng mục "Nên xử lý trước" tối đa 3 việc và một câu kết luận tổng thể. Mặc định chỉ đọc, không tự sửa khi chưa được yêu cầu.
