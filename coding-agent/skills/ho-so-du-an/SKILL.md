---
name: ho-so-du-an
description: Ghi và cập nhật hồ sơ bền vững của dự án (quy ước, quyết định lâu dài, thông tin ổn định) theo kiểu MEMORY để các phiên sau dùng lại đúng. Dùng khi người dùng nhờ ghi nhớ một quy ước mới, khi bắt đầu việc lớn cần nắm ngữ cảnh dự án lâu dài, hoặc khi hồ sơ hiện tại đã cũ.
---
# Ho So Du An

1. Đọc hồ sơ hiện có trước (MEMORY/USER của dự án nếu có và các tài liệu quy ước được dẫn tới) để tránh ghi trùng hoặc ghi ngược quyết định đã chốt mà không nêu rõ là thay thế.
2. Chỉ ghi điều bền vững: quy ước đặt tên/lệnh chạy chuẩn, quyết định kiến trúc đã chốt, thông tin môi trường ổn định, sở thích lặp lại của người dùng; tuyệt đối không ghi log tạm thời, tiến độ ngắn hạn, dữ liệu suy đoán hay khóa bí mật.
3. Mỗi mục ghi kèm lý do ngắn và ngày; mục thay thế quyết định cũ phải nêu rõ thay thế mục nào để người đọc sau không nhầm cả hai cùng đúng.
4. Dùng công cụ memory của coding agent với `action=read` trước khi `add`/`replace`, và ghi bằng văn bản nguyên văn có thể khớp lại khi cần sửa (`replace`/`remove` khớp theo oldText chính xác).
5. Khi được nhờ bằng văn bản thường thay vì công cụ memory, vẫn tuân cùng nguyên tắc: tách "hồ sơ bền vững" khỏi "việc đang làm trong phiên này" rõ ràng.
6. Báo cáo cuối liệt kê mục đã thêm/thay thế/xoá và trích nguyên văn phần vừa ghi để người dùng soát.
