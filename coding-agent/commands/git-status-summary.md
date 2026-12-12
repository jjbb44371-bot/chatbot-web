---
description: Tóm tắt thay đổi chưa commit bằng tiếng Việt
agent: plan
---
Tóm tắt các thay đổi hiện tại trong workspace. Phạm vi tùy chọn (mặc định toàn bộ): $ARGUMENTS

Lấy bằng chứng thật bằng khối shell sau (nếu bị từ chối, báo rõ là không lấy được và dừng ở phần đánh giá):

!`git status --short`
!`git diff --stat`

Rồi trả lời bằng tiếng Việt:
1. Nhóm file theo mục đích (code, test, tài liệu, cấu hình) — mỗi nhóm một dòng.
2. Chỉ ra file nào trông như rác/tạm/bí mật không nên commit.
3. Đề xuất các commit tách riêng (mỗi commit một ý) kèm thông điệp gợi ý ngắn ở dạng Conventional Commits, chưa tự commit.
