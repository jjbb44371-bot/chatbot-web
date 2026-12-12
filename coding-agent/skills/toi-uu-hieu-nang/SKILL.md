---
name: toi-uu-hieu-nang
description: Phân tích và đề xuất tối ưu hiệu năng dựa trên đường nóng và số liệu đo. Dùng khi người dùng phàn nàn chậm, nhờ tối ưu một luồng, hoặc muốn giảm tải cho một truy vấn/vòng lặp.
---
# Tối ưu hiệu năng

1. Xác định đường nóng thật bằng đọc code: vòng lặp, truy vấn trong vòng lặp, I/O theo từng phần tử, xử lý trên mỗi request.
2. Đo trước khi sửa khi có thể: ghi thời gian, đếm số lần gọi thành phần chậm, đặt mốc số liệu cụ thể để đối chiếu sau.
3. Ưu tiên các sửa không đổi hành vi: giảm truy vấn thừa, gộp I/O, cắt dữ liệu không dùng, thêm index đúng chỗ, giới hạn kết quả.
4. Mỗi đề xuất gồm: điểm nghẽn bằng chứng ở đâu, cách sửa, rủi ro hồi quy, cách đo lại sau sửa.
5. Không tối ưu cảm tính các đoạn không nằm trên đường nóng; không đổi thuật toán lớn khi sửa nhỏ đã đạt.
6. Báo cáo số liệu trước/sau nếu đã chạy đo thật; không bịa con số.
