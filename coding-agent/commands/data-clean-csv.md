---
description: Làm sạch dữ liệu CSV/JSON theo luật đã nêu và báo cáo trước/sau
agent: build
model: auto
subagent: false
---
File dữ liệu và luật làm sạch: $ARGUMENTS

1. Trước khi kết luận, lấy trạng thái hiện tại bằng khối shell sau (nếu bị từ chối duyệt, bỏ qua và làm tiếp phần còn lại):

!`git status --short`

1. Đọc mẫu đầu/cuối của file trong phạm vi $1 và chốt luật làm sạch thành danh sách kiểm được (cắt khoảng trắng, chuẩn hoá ngày/số, bỏ dòng trùng...) trước khi sửa.
2. Áp luật lên bản sao/thư mục làm việc được giao, không ghi đè file gốc khi người dùng chưa nói rõ ghi đè.
3. Báo cáo số dòng trước/sau, số dòng bị loại kèm lý do từng nhóm, và vài dòng mẫu sau làm sạch để người dùng soát.

Nếu $1 không được truyền, hãy tự suy phạm vi hẹp nhất hợp lý từ ngữ cảnh hội thoại và nêu phạm vi đã chọn ở đầu báo cáo.
