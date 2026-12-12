---
name: xu-ly-json
description: Đọc, kiểm chứng và chuyển đổi dữ liệu JSON an toàn. Dùng khi người dùng đưa JSON cần nén/định dạng lại, trích xuất trường, hoặc kiểm tra tính hợp lệ trước khi nạp vào hệ thống.
---
# Xử lý JSON

1. Kiểm tra tính hợp lệ cú pháp trước mọi thao tác (parse thật, không đoán bằng mắt); báo vị trí lỗi nếu JSON gián đoạn.
2. Đọc cấu trúc thật: các trường ở cấp cao nhất, kiểu dữ liệu từng trường, các trường có thể thiếu/khác kiểu giữa các bản ghi.
3. Khi chuyển đổi: giữ nguyên trường không liên quan; không tự đổi tên trường nếu chưa được yêu cầu; xử lý giá trị thiếu bằng quy ước nêu rõ trong báo cáo.
4. Không ghi đè file gốc khi chưa sao lưu; đầu ra ghi file mới và nêu đường dẫn.
5. Che giá trị nhạy cảm (token, khóa) nếu vô tình xuất hiện trong dữ liệu mẫu khi báo cáo.
6. Báo cáo: số bản ghi vào/ra, trường hợp bị loại kèm lý do, và cách kiểm tra lại (parse lại đầu ra, đếm bản ghi).
