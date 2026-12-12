---
description: Refactor một module an toàn theo từng bước nhỏ có kiểm chứng
agent: build
---
Refactor an toàn phạm vi: $ARGUMENTS

Nguyên tắc bắt buộc:
1. Trước khi sửa, chạy kiểm tra hiện có của dự án để có mốc xanh; ghi lại kết quả. Nếu mốc đã đỏ từ trước, báo rõ và chỉ tiếp tục phần không liên quan phần đỏ.
2. Chia refactor thành các bước nhỏ, mỗi bước giữ nguyên hành vi bên ngoài; sau mỗi bước lớn chạy lại kiểm tra liên quan.
3. Không đổi tên API công khai, không đổi định dạng dữ liệu lưu trữ, không thêm dependency khi chưa được yêu cầu.
4. Phạm vi ưu tiên nếu có đối số vị trí: $1.
5. Báo cáo cuối: file đã đổi, hành vi giữ nguyên ra sao, và kết quả kiểm tra sau refactor (số liệu thật từ lần chạy cuối).
