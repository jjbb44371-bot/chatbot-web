---
name: refactor-an-toan
description: Refactor có kiểm chứng từng bước, giữ nguyên hành vi bên ngoài. Dùng khi người dùng nhờ dọn code, tách hàm, bỏ trùng lặp hoặc đổi cấu trúc một module.
---
# Refactor an toàn

1. Chụp mốc trước: chạy kiểm tra hiện có của dự án, ghi lại kết quả. Mốc đã đỏ từ trước thì báo rõ và tách phần đỏ không liên quan khỏi đánh giá refactor.
2. Chỉ dọn trong phạm vi được giao; không đổi tên API công khai, định dạng lưu trữ, hay văn bản người dùng thấy khi chưa được yêu cầu.
3. Chia thành bước nhỏ: mỗi bước đổi một thứ (đổi tên cục bộ, tách hàm, bỏ trùng lặp) và giữ hành vi như cũ.
4. Sau mỗi bước đáng kể, chạy lại đúng kiểm tra của bước 1. Kết quả sau refactor không được tệ hơn mốc trước.
5. Không tiện tay sửa lỗi ngoài phạm vi — liệt kê chúng riêng để người dùng quyết định.
6. Báo cáo: file đã đổi (mỗi file một dòng), hành vi giữ nguyên thế nào, kết quả kiểm tra cuối bằng số liệu thật.
