---
description: Rà soát code tìm lỗi, rủi ro và đoạn cần tối ưu (chỉ đọc)
agent: plan
---
Rà soát (chỉ đọc, không sửa file trong lượt này): $ARGUMENTS

Phạm vi ưu tiên: $1

Đọc kỹ các file thuộc phạm vi, rồi báo cáo theo mức độ nghiêm trọng giảm dần:
- Lỗi đúng (bug): đường dẫn file + số dòng, tình huống kích hoạt, ảnh hưởng.
- Rủi ro bảo mật/độ tin cậy: đầu vào chưa kiểm chứng, rò rỉ bí mật, đường dẫn thoát workspace, lỗi nuốt ngoại lệ.
- Thiếu test: nhánh nào chưa có test bao phủ.
- Chỉ đề xuất sửa, không tự sửa trong lượt này. Mỗi mục tối đa 3 dòng, kết thúc bằng mục "Nên sửa trước" gồm tối đa 3 việc.
