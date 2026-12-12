---
name: toi-uu-truy-van-sql
description: Tối ưu truy vấn SQL chậm bằng cách đọc kế hoạch thực thi và sửa có kiểm chứng số đo trước/sau. Dùng khi một truy vấn/endpoint chậm, có cảnh báo N+1, hoặc index bị nghi ngờ không được dùng.
---
# Toi Uu Truy Van Sql

1. Ghi lại truy vấn gốc nguyên văn và số đo nền (thời gian chạy trung vị của ít nhất 3 lần) trước khi chạm vào; không tối ưu bằng cảm giác.
2. Lấy kế hoạch thực thi (`EXPLAIN QUERY PLAN` với SQLite, `EXPLAIN ANALYZE` với PostgreSQL/MySQL khi được phép tại môi trường đó) và chỉ ra nút quét toàn bảng/join gây chi phí.
3. Kiểm tra các ứng viên sửa theo thứ tự rẻ trước đắt: thu hẹp điều kiện lọc và cột chọn, sửa join thừa, thêm/sửa index khớp điều kiện lọc + sắp xếp, cuối cùng mới cân nhắc đổi cấu trúc truy vấn.
4. Với nghi ngờ N+1, đếm số truy vấn con bằng log/thiết bị đếm trong lượt kiểm tra ngắn; sửa bằng một truy vấn gộp (join hoặc IN) và đếm lại.
5. Mỗi index thêm vào phải nêu truy vấn nó phục vụ và chi phí ghi kèm theo; không thêm index phòng thủ cho cột không ai lọc theo.
6. Đo lại cùng điều kiện như bước 1, báo cáo trước/sau kèm kế hoạch thực thi mới; nếu không cải thiện rõ, giữ nguyên truy vấn gốc và báo nguyên nhân còn lại.
