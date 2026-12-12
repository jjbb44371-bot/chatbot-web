---
description: Chạy kiểm tra hiện có và phân loại lỗi/fail
agent: build
---
Chạy kiểm tra của dự án cho phạm vi: $ARGUMENTS

Trước khi kết luận, lấy trạng thái thay đổi hiện tại bằng khối shell sau (nếu bị từ chối, bỏ qua và làm tiếp phần còn lại):

!`git status --short`

Việc cần làm:
1. Tìm lệnh kiểm tra đúng của dự án (ưu tiên `npm run check` nếu có trong package.json, rồi tới `npm test` hoặc lệnh test mà người dùng nêu trong $ARGUMENTS).
2. Chạy đúng lệnh đó, giữ nguyên đầu ra lỗi quan trọng nhất. Không tự sửa test để cho qua.
3. Báo cáo bằng tiếng Việt, gọn: lệnh đã chạy, số mục đạt/lỗi nếu đầu ra có, và với mỗi lỗi: file + dòng (nếu có), nguyên nhân ngắn, bước sửa đề xuất tiếp theo. Nếu $1 được truyền, ưu tiên phân tích đúng phạm vi đó trước.
4. Không khẳng định "đã đạt" nếu lệnh chưa thực sự chạy xong.
