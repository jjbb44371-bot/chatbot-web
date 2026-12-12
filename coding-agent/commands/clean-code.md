---
description: Dọn mã trùng lặp/rối trong một module, giữ nguyên hành vi
agent: build
---
Dọn mã phạm vi: $ARGUMENTS

1. Chạy kiểm tra hiện có để có mốc xanh trước khi dọn; mốc đỏ sẵn thì báo rõ phần đỏ không liên quan.
2. Chỉ dọn trong phạm vi được nêu (ưu tiên $1): bỏ trùng lặp thật, đổi tên cục bộ cho rõ nghĩa, tách hàm dài khi các nhánh đọc hiểu được ngay. Không đổi API công khai, không đổi văn bản người dùng nhìn thấy trừ khi được yêu cầu.
3. Sau dọn, chạy lại đúng kiểm tra đó và đối chiếu: kết quả phải không tệ hơn mốc trước.
4. Báo cáo diff theo file bằng một dòng mỗi file và nêu rõ phần nào cố ý không dọn vì rủi ro.
