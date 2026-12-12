---
name: tao-pr-description
description: Soạn mô tả pull request từ diff thật có kiểm chứng. Dùng khi người dùng nhờ viết PR description, chuẩn bị hợp nhất nhánh, hoặc tóm tắt thay đổi để mở PR.
---
# Mô tả PR

1. Đọc diff và lịch sử commit thật của nhánh trước khi viết; không soạn theo trí nhớ.
2. Cấu trúc: Tóm tắt thay đổi (ý nghĩa cho người đọc); Thay đổi chính theo file/nhóm; Kiểm chứng đã chạy (lệnh + kết quả thật, nêu rõ nếu chưa chạy); Rủi ro và điểm cần người duyệt chú ý; Cách quay lui nếu hợp nhất lỗi.
3. Liệt kê file đổi kèm thay đổi chính trong một dòng cho mỗi file thay vì chép toàn bộ diff.
4. Đánh dấu rõ phần nào đã kiểm tra bằng chạy thật, phần nào chỉ đọc code.
5. Không khẳng định số liệu test chưa chạy; không đưa bí mật hay đường dẫn máy cá nhân vào mô tả.
