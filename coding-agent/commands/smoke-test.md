---
description: Chạy kiểm tra khói (smoke) trên luồng chính
agent: build
---
Chạy smoke test cho luồng: $ARGUMENTS

1. Xác định luồng chính cần kiểm tra từ mô tả (ưu tiên $1): bước vào, thao tác chính, kết quả mong đợi nhìn thấy được.
2. Chạy kiểm tra tự động sẵn có liên quan trước (`npm run check`/test của dự án); nếu cần mở trang thật, nêu rõ cửa sổ/thiết bị đã dùng để quan sát.
3. Báo cáo từng bước PASS/FAIL kèm bằng chứng ngắn; bước FAIL thì dừng ở nguyên nhân quan sát được, phân biệt lỗi hệ thống với lỗi thao tác của người chạy.
4. Không tự ý sửa code trong lượt smoke trừ khi người giao việc nói rõ kèm theo.
