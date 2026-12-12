---
name: toi-uu-sql
description: Rà soát truy vấn SQL, chỉ mục và phân trang để giảm tải cơ sở dữ liệu. Dùng khi có truy vấn chậm, N+1, hoặc cần thêm index cho một bảng thường lọc.
---
# Tối ưu SQL

1. Tìm mọi truy vấn chạm tới bảng liên quan bằng grep tên bảng trong workspace; đọc schema thật (bảng, cột, index hiện có).
2. Kiểm tra từng truy vấn: lọc theo chủ sở hữu/khóa có chưa, `SELECT` thừa cột không (tránh `SELECT *`), có truy vấn trong vòng lặp không, có phân trang/giới hạn không.
3. Đối chiếu index: cột được lọc thường xuyên, cột join, cột sắp xếp có index phù hợp chưa; tránh bọc hàm lên cột đã index làm vô hiệu index.
4. Đề xuất kèm: truy vấn thay thế, index đề xuất (nếu tạo mới cần nêu tác động ghi dữ liệu), và cách đo trước/sau (thời gian chạy, EXPLAIN nếu engine hỗ trợ).
5. Không tự chạy migration/index thay đổi cấu trúc khi chưa được duyệt.
