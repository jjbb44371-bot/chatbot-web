---
description: Rà soát truy vấn SQL và chỉ mục
agent: plan
---
Rà soát SQL trong phạm vi: $ARGUMENTS

1. Tìm mọi truy vấn chạm tới bảng được nêu (ưu tiên $1) bằng grep tên bảng trong workspace.
2. Kiểm tra từng truy vấn: lọc theo khóa/tenant có chưa, có `SELECT *` thừa cột không, có truy vấn trong vòng lặp (N+1) không, phân trang có giới hạn không.
3. Đối chiếu schema: cột được lọc/sắp xếp có index phù hợp không; truy vấn có dùng hàm lên cột đã index khiến index vô hiệu không.
4. Đề xuất truy vấn thay thế kèm lý do và cách đo trước/sau (EXPLAIN nếu engine hỗ trợ). Chỉ đọc trong lượt này.
