---
description: Viết hoặc bổ sung test cho một module/hàm chỉ định
agent: build
model: auto
---
Viết/bổ sung test cho: $ARGUMENTS

Phạm vi ưu tiên (đối số vị trí): $1

Quy trình:
1. Đọc module đích và các test hiện có cùng thư mục để theo đúng framework, quy ước đặt tên và helper đang dùng. Không thêm dependency mới nếu dự án chưa dùng.
2. Chỉ viết test cho hành vi thật: trường hợp đúng, biên (rỗng/0/null), và trường hợp lỗi đã biết. Mỗi test nêu rõ mong đợi bằng tên test.
3. Chạy riêng các test mới viết trước; nếu đỏ, sửa code test hoặc báo rõ vì sao kỳ vọng chưa khớp code — không nới lỏng assert cho qua.
4. Chạy lại toàn bộ test liên quan (hoặc `npm run check` nếu dự án dùng) và báo kết quả cuối kèm danh sách file đã tạo/sửa.
