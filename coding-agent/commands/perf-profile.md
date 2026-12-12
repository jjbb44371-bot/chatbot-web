---
description: Lập hồ sơ hiệu năng và chỉ ra điểm nghẽn khả nghi
agent: plan
---
Phân tích hiệu năng phạm vi: $ARGUMENTS

1. Đọc code trên đường nóng (vòng lặp, truy vấn trong vòng lặp, xử lý mỗi request) trước khi kết luận — không đoán điểm nghẽn theo trực giác.
2. Chỉ ra: thao tác lặp lại không cần thiết, I/O tuần tự có thể gộp, tải dữ liệu thừa, và chỗ thiếu giới hạn đầu ra.
3. Với mỗi điểm nghẽn đề xuất: cách đo xác nhận trước khi sửa (log thời gian, đếm số lần gọi...) và sửa tối thiểu kèm rủi ro hồi quy.
4. Nếu người dùng truyền số liệu đo trong $1, dùng đúng số đó làm mốc so sánh. Chỉ phân tích trong lượt này.
