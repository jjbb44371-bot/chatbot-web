---
description: Lập kế hoạch di chuyển dữ liệu/code an toàn
agent: plan
---
Lập kế hoạch di chuyển cho yêu cầu: $ARGUMENTS

1. Khảo sát hiện trạng thật trước: các file/bảng/định dạng liên quan hiện đang ở đâu, kích thước ước lượng, nơi nào đọc/ghi chúng.
2. Viết kế hoạch theo bước có điểm quay lui: sao lưu → chuyển đổi thử trên bản sao → kiểm chứng số lượng/đối chiếu mẫu → chuyển thật → kiểm tra sau chuyển → giữ bản cũ tối thiểu bao lâu.
3. Nêu rõ rủi ro từng bước và cách phát hiện sớm (truy vấn đếm, kiểm tra mẫu, thời gian chạy dự kiến).
4. Chỉ lập kế hoạch trong lượt này; không chạy di chuyển thật khi chưa được duyệt. Phạm vi ưu tiên: $1.
