---
name: debug-hieu-nang
description: Tìm nguyên nhân giảm hiệu năng bằng số đo thực tế và loại trừ từng giả thuyết một. Dùng khi người dùng báo chậm, treo, tốn tài nguyên, hoặc một tác vụ chạy lâu bất thường mà chưa rõ ở khâu nào.
---
# Debug Hieu Nang

1. Viết lại triệu chứng thành số đo được: tác vụ nào, chậm từ bao giờ, chậm bao nhiêu so với mốc được coi là bình thường, trên dữ liệu/cấu hình nào.
2. Lập danh sách giả thuyết xếp theo khả năng (vòng lặp/quét dữ liệu lớn, gọi mạng nối tiếp, tải lại dữ liệu không cần, render lặp) và chọn giả thuyết rẻ nhất để kiểm chứng trước.
3. Đo tại điểm nghi ngờ: thời gian từng khâu, số lần lặp, kích thước dữ liệu xử lý; ghi cả số trước khi sửa để có mốc đối chiếu.
4. Chỉ sửa một nguyên nhân mỗi vòng, đo lại ngay; vòng sửa mà số đo không đổi thì quay lại danh sách giả thuyết thay vì chồng thêm tối ưu.
5. Phân biệt "chậm do thuật toán" với "chậm do môi trường" (máy yếu, mạng, giới hạn gói dịch vụ) bằng một phép đo hạ tầng đơn giản trước khi kết luận.
6. Báo cáo cuối gồm: triệu chứng đo được, nguyên nhân đã xác nhận kèm bằng chứng, thay đổi đã làm, số đo trước/sau; phần chưa xác nhận ghi rõ là giả thuyết.
