---
description: Quét rà soát bảo mật theo checklist của dự án
agent: plan
subagent: true
---
Rà soát bảo mật phạm vi: $ARGUMENTS

Áp dụng đúng các giới hạn cứng của dự án (không đề xuất đường vòng):
1. Bí mật: khóa API/system prompt có lọt vào code frontend, log, hay file mẫu không; file `.env*` có bị đọc/ghi qua công cụ không.
2. Đầu vào: mọi đầu vào từ trình duyệt có được kiểm chứng phía server không (kể cả khi gọi API trực tiếp); đường dẫn có bị thoát workspace (`../`, symlink, tuyệt đối) không.
3. Lệnh: có lệnh shell nào chạy ngoài cổng quyền, có mẫu tải-về-rồi-chạy (`curl|sh`) không.
4. SSRF/quyền đào: URL do người dùng cấp có qua lớp chặn địa chỉ nội bộ không.
Mỗi phát hiện: file + dòng, mức nghiêm trọng, cách sửa ngắn gọn. Chỉ đọc, không sửa trong lượt này; phạm vi ưu tiên $1.
