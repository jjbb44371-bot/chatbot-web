---
name: kiem-thu-truc-tiep
description: Thực hiện kiểm thử thủ công có kịch bản và ghi lại bằng chứng theo từng bước. Dùng khi người dùng nhờ test tay một tính năng, kiểm tra hồi quy sau sửa, hoặc cần đối chiếu hành vi thật với kỳ vọng của GDD/tài liệu.
---
# Kiem Thu Truc Tiep

1. Đọc tính năng đích và tiêu chí chấp nhận (story/GDD/tài liệu liên quan) trước; viết danh sách kịch bản ngắn gồm: điều kiện tiên quyết, thao tác từng bước, kết quả mong đợi quan sát được.
2. Bao phủ tối thiểu bốn lớp: happy path, biên (rỗng/lớn/lỗi nhập), đường lỗi đã biết, và một trường hợp "làm ngược" (bấm gửi hai lần, tải lại trang giữa chừng).
3. Chạy từng kịch bản đúng thứ tự, ghi lại kết quả thật: đặt/tắt, thời gian, ảnh chụp màn hình hoặc trích đoạn log khi có; không ghi "đạt" cho bước chưa làm.
4. Khi lệch kỳ vọng, dừng ở điểm lệch, ghi: bước nào, hành vi thật, hành vi mong đợi, bằng chứng (dòng log/screenshot). Không tự sửa kỳ vọng cho khớp hành vi, cũng không tự sửa code trong lượt kiểm thử thuần nếu người dùng chỉ nhờ kiểm thử.
5. Đọc mẫu lập kế hoạch chi tiết ở references/ke-hoach-kiem-thu-thu-cong.md khi tính năng có nhiều hơn 5 kịch bản.
6. Báo cáo cuối một bảng kịch bản — kết quả đạt/lỗi/chưa chạy và bằng chứng kèm theo; lỗi xếp theo mức độ ảnh hưởng người dùng trước.
