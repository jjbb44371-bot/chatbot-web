---
name: danh-gia-chuc-nang
description: Đánh giá mức độ hoàn thành của một chức năng so với đặc tả và tiêu chí chấp nhận bằng bằng chứng chạy thật. Dùng khi người dùng hỏi chức năng đã xong chưa, cần soát trước khi bàn giao, hoặc cần danh sách việc còn thiếu để hoàn thiện.
---
# Danh Gia Chuc Nang

1. Liệt kê tiêu chí chấp nhận từ đặc tả/story/tài liệu liên quan thành danh sách kiểm được (mỗi tiêu chí một hành vi quan sát được); tiêu chí không có trong tài liệu thì đánh dấu là suy luận, không tự nâng thành yêu cầu.
2. Với mỗi tiêu chí, tìm bằng chứng ở mức mạnh nhất có thể: chạy thật > test tự động bao phủ > đọc mã. Ghi rõ mức bằng chứng cho từng tiêu chí.
3. Phân loại từng tiêu chí: ĐẠT (có bằng chứng chạy), CHƯA ĐẠT (chạy thấy lệch), CHƯA KIỂM CHỨNG (chưa chạy được, nêu lý do và cách để kiểm chứng).
4. Kiểm tra thêm các cạnh dễ bỏ sót so với đặc tả: quyền truy cập theo tài khoản, đầu vào biên, dữ liệu cũ từ trước tính năng.
5. Tổng hợp phần còn thiếu thành danh sách việc cụ thể theo thứ tự ưu tiên người dùng, kèm trích dẫn file/dòng hoặc kịch bản kiểm chứng cho từng việc.
6. Kết luận một dòng đầu báo cáo (“đạt X/Y tiêu chí, còn Z việc”) rồi mới đến chi tiết; không kết luận đạt toàn bộ khi còn tiêu chí CHƯA KIỂM CHỨNG.
