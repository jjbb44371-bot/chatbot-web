# Mẫu kế hoạch kiểm thử thủ công

## Mẫu một kịch bản

- Mã: TC-01
- Tính năng/bước: mô tả ngắn
- Tiên quyết: dữ liệu, tài khoản, trạng thái hệ thống cần có
- Các bước: 1) ... 2) ... 3) ...
- Mong đợi: kết quả quan sát được (chữ trên màn hình, trạng thái, dữ liệu lưu)
- Bằng chứng: ảnh chụp/log/dòng trích dẫn
- Kết quả: ĐẠT / LỖI / CHƯA CHẠY (kèm lý do nếu chưa chạy)

## Mức độ lỗi để xếp ưu tiên

- Nghiêm trọng: mất dữ liệu, lộ dữ liệu người dùng khác, không đăng nhập/không gửi được việc cốt lõi.
- Cao: tính năng chính sai hành vi với đầu vào hợp lệ thường gặp.
- Trung bình: sai với đầu vào biên, thông báo lỗi gây hiểu nhầm nhưng vẫn tiếp tục được.
- Thấp: chữ/thuật ngữ lệch, khoảng cách/layout, lỗi chỉ xuất hiện ở cấu hình hiếm.

## Quy tắc ghi bằng chứng

Không ghi "đã kiểm tra" mà không có bằng chứng quan sát được. Ghi tách bạch ba loại phát hiện: ĐÃ QUAN SÁT (đã chạy thấy), ĐỌC TRONG CODE (chưa chạy), GIẢ THUYẾT (chưa kiểm chứng).
