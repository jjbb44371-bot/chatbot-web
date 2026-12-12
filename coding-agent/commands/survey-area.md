---
description: Khảo sát một khu vực code bằng lượt con chỉ-đọc rồi tổng hợp cho lượt chính
agent: build
model: auto
subagent: true
---
Khảo sát khu vực: $ARGUMENTS

Trước khi giao việc con, lấy trạng thái repo bằng khối shell sau (nếu bị từ chối, bỏ qua):

!`git status --short`

Việc cần làm:
1. Mở một subagent ở profile `explore` với nhiệm vụ tự chứa về khu vực trong $1: cấu trúc file chính, các điểm nối, và ba file nên đọc tiếp.
2. Đối chiếu kết quả con bằng cách đọc trực tiếp hai file quan trọng nhất mà nó dẫn tới; không sao chép nguyên văn kết quả con vào báo cáo.
3. Báo cáo cuối bằng tiếng Việt: bản đồ 5-10 dòng, các điểm nối chính kèm file:dòng, và phần chưa khảo sát được.
