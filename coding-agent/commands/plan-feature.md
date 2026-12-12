---
description: Lập kế hoạch tính năng theo từng lát kiểm chứng được trước khi viết mã
agent: plan
model: auto
subagent: true
---
Tính năng cần lập kế hoạch: $ARGUMENTS

Trước khi chốt kế hoạch, xem các thay đổi gần đây bằng khối shell sau (nếu bị từ chối, bỏ qua):

!`git log --oneline -10`

Việc cần làm:
1. Đọc các module liên quan tới $1 và xác định điểm nối thật (đường dẫn file + hàm) mà tính năng sẽ chạm tới.
2. Chia việc thành các lát nhỏ nhất kiểm chứng độc lập được, mỗi lát ghi: mục tiêu, file dự kiến động vào, cách kiểm chứng (test/lệnh chạy thử cụ thể).
3. Nếu cần thêm ngữ cảnh, giao subagent `explore` một nhiệm vụ con tự chứa để lập bản đồ phần chưa rõ, rồi hợp nhất kết quả — không tự suy điểm nối khi chưa đọc mã.
4. Kết thúc bằng danh sách rủi ro/câu hỏi mở cần người dùng quyết định; lượt này chỉ lập kế hoạch, không sửa mã.
