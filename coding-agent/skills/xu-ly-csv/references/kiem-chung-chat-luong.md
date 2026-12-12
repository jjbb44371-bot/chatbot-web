# Kiểm chứng chất lượng CSV

Các kiểm tra nên chạy trước khi dùng dữ liệu:
- Mỗi dòng có đúng số cột như dòng tiêu đề không? Dòng thiếu thường do dấu phân cách trong trường có trích dẫn.
- Cột ngày: cùng một định dạng xuyên suốt? Cột số: có ký tự phân cách nghìn hay dấu phẩy thập phân lẫn lộn?
- Khóa nghiệp vụ: có dòng trùng khóa không, dòng nào giữ lại theo quy tắc đã thống nhất?
- Giá trị rỗng: rỗng thật hay là chuỗi "null"/"N/A" cần chuẩn hoá?
- Encoding: file có phải UTF-8 không; nếu có ký tự lạ, thử lại với bước nhận diện encoding trước khi kết luận dữ liệu hỏng.

Báo cáo kết quả các kiểm tra này bằng số dòng cụ thể thay vì nhận xét chung chung.
