---
description: Rà soát phụ thuộc và phiên bản thư viện
agent: plan
---
Rà soát phụ thuộc của dự án. Phạm vi tùy chọn: $ARGUMENTS

Đọc bằng chứng thật:

!`git status --short`

1. Đọc `package.json`/`package-lock.json` (hoặc lockfile tương ứng): phân biệt phụ thuộc trực tiếp/gián tiếp, bản ghim lỏng/chặt.
2. Chỉ ra rủi ro đã biết trong chính dự án (ví dụ bản SDK bị cấm dùng vì lý do bảo mật — đối chiếu AGENTS.md/README nếu có) thay vì bịa CVE.
3. Liệt kê thư viện có thể bỏ được (không còn import), thư viện trùng chức năng, và đề xuất nâng cấp kèm rủi ro hồi quy — không tự nâng cấp trong lượt này.
4. Nếu $1 chỉ một thư viện cụ thể, tập trung rà soát thư viện đó trước.
