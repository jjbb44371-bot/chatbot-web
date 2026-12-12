---
name: debugging
description: Gỡ lỗi có hệ thống bằng tái hiện tối thiểu, bằng chứng và phân biệt giả thuyết với sự thật. Dùng khi có lỗi, test đỏ, hành vi sai mong đợi hoặc stack trace cần thu hẹp nguyên nhân.
---
# Gỡ lỗi có hệ thống

1. Viết lại triệu chứng thành kịch bản tái hiện tối thiểu: đầu vào cụ thể, các bước, kết quả mong đợi, kết quả thực tế.
2. Chạy đúng kịch bản đó trước khi đọc code lan man. Chưa tái hiện được thì nêu rõ đang thiếu thông tin gì.
3. Thu hẹp theo đường đi của dữ liệu: lần theo từ điểm lỗi ngược về nơi dữ liệu trở nên sai; kiểm tra các giả định ngầm (giá trị mặc định, thứ tự chạy, cache cũ).
4. Phân biệt trong báo cáo: (a) đã chạy và quan sát thấy, (b) đọc thấy trong code, (c) giả thuyết chưa kiểm chứng. Không nói (c) như (a).
5. Sửa nguyên nhân gốc bằng thay đổi tối thiểu; không sửa tünet bằng cách nới assert test hay nuốt ngoại lệ.
6. Chạy lại đúng kịch bản tái hiện và toàn bộ kiểm tra liên quan; báo kết quả trước/sau.
