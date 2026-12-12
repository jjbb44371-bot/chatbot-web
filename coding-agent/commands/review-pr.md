---
description: Tóm tắt và đánh giá một pull request / đoạn diff
agent: plan
subagent: true
---
Đánh giá thay đổi: $ARGUMENTS

Lấy danh sách file đã đổi bằng khối shell sau (bỏ qua nếu bị từ chối):

!`git diff --stat HEAD`

Việc cần làm:
1. Đọc diff thật của các file trên (không đoán theo mô tả).
2. Tóm tắt ý nghĩa thay đổi trong tối đa 5 gạch đầu dòng.
3. Liệt kê rủi ro: hành vi đổi ngoài ý muốn, thiếu test, rủi ro tương thích ngược, và câu hỏi cần người viết PR trả lời trước khi hợp nhất.
4. Kết luận rõ: nên hợp nhất / hợp nhất sau khi sửa các mục đã liệt kê / chưa nên hợp nhất, kèm lý do một câu.
