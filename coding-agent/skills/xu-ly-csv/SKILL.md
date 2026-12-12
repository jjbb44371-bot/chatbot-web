---
name: xu-ly-csv
description: Đọc, kiểm chứng và chuyển đổi dữ liệu CSV/định dạng bảng an toàn. Dùng khi người dùng đưa file CSV cần làm sạch, đếm, lọc, gộp hoặc đổi định dạng.
---
# Xử lý CSV

1. Đọc file thật trước: tên cột, số dòng, vài dòng mẫu, phát hiện encoding và dấu phân cách thực tế (phẩy, chấm phẩy, tab).
2. Kiểm chứng chất lượng: dòng thiếu cột, giá trị ngày/số không nhất quán, khóa trùng, khoảng trắng thừa, ký tự lạ.
3. Không ghi đè file gốc khi chưa có sao lưu; đầu ra ghi file mới và nêu đường dẫn rõ ràng.
4. Chuyển đổi bằng script ngắn trong workspace khi dữ liệu lớn; xử lý theo từng dòng, không nạp toàn bộ vào bộ nhớ khi file lớn.
5. Giữ nguyên định dạng ngày/số quen thuộc của dữ liệu gốc trừ khi được yêu cầu đổi.
6. Báo cáo: dòng vào/ra, dòng bị loại và lý do, vài dòng mẫu đầu ra để kiểm chứng, và lệnh chạy lại nếu có script.
