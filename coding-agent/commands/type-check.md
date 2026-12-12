---
description: Chạy và phân loại lỗi kiểu/tĩnh trong dự án
agent: build
---
Chạy kiểm tra tĩnh/kiểu cho phạm vi: $ARGUMENTS

1. Xác định lệnh kiểm tra thật của dự án từ package.json (ưu tiên `npm run check`, hoặc lệnh typecheck/lint được khai). Chạy đúng lệnh đó; khi cần gỡ lỗi, chạy thu hẹp theo file ở $1 trước.
2. Gom lỗi theo file và theo loại (hết biến, sai kiểu, import thừa...), bỏ qua lỗi trùng lặp hàng loạt cùng một gốc.
3. Sửa các lỗi thuộc phạm vi được giao; lỗi ngoài phạm vi chỉ liệt kê, không tiện tay sửa lan.
4. Chạy lại toàn bộ lệnh kiểm tra và báo số lỗi trước/sau bằng số liệu thật.
