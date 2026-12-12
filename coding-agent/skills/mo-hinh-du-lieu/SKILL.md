---
name: mo-hinh-du-lieu
description: Thiết kế/kiểm tra mô hình dữ liệu (bảng, trường, quan hệ, khóa) trước khi lưu vào hệ thống. Dùng khi người dùng nhờ thêm bảng/cột, chuẩn hoá dữ liệu, hoặc rà soát schema hiện có.
---
# Mô hình dữ liệu

1. Đọc schema và code truy vấn hiện tại trước khi đề xuất; mô hình mới phải khớp cách hệ thống đang đọc/ghi thật.
2. Mỗi bảng/cột đề xuất nêu: mục đích, kiểu dữ liệu, khóa chính/khóa ngoại, bắt buộc hay không, giá trị mặc định cho dữ liệu cũ.
3. Quan hệ một-nhiều/nhiều-nhiều khai rõ phía sở hữu và hành vi xóa (xóa cha thì con thế nào) — chọn khóa ngoại có xóa dây chuyền chỉ khi nghiệp vụ đòi, và nêu rõ.
4. Kiểm tra trùng lặp dữ liệu: trường nào lặp lại ở nhiều bảng mà đáng tách ra bảng riêng; trường suy diễn được có nên lưu cứng không.
5. Liệt kê truy vấn mẫu quan trọng nhất mà mô hình phải trả lời nhanh (theo chủ sở hữu, theo thời gian...) và index tương ứng.
6. Không tự chạy migration thay đổi dữ liệu thật khi chưa được duyệt; ghi sẵn mẫu migration/rollback để người dùng duyệt.
