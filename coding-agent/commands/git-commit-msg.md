---
description: Gợi ý thông điệp commit cho các thay đổi hiện tại
agent: plan
---
Gợi ý thông điệp commit cho thay đổi hiện tại. Phạm vi tùy chọn: $ARGUMENTS

Đọc bằng chứng thật:

!`git diff --stat`
!`git diff --cached --stat`

Việc cần làm:
1. Nếu có thay đổi đã staged, ưu tiên gợi ý cho phần staged; nói rõ đang gợi ý theo staged hay toàn bộ.
2. Mỗi gợi ý: một dòng tiêu đề theo mẫu <type>(<scope>): <mô tả> (type thuộc feat/fix/docs/test/refactor/chore), một đoạn thân ngắn nêu vì sao đổi và phần đã kiểm tra.
3. Nếu thay đổi gồm nhiều ý không liên quan, đề nghị tách thành nhiều commit và liệt kê từng nhóm file.
4. Chỉ gợi ý trong lượt này, không tự chạy `git commit`.
