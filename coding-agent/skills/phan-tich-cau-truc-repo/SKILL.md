---
name: phan-tich-cau-truc-repo
description: Phân tích cấu trúc kho mã nguồn gồm thành phần chính, luồng dữ liệu và điểm nối để trả lời câu hỏi kiến trúc. Dùng khi người dùng nhờ giải thích repo lạ, lập bản đồ thư mục trước khi sửa lớn, hoặc cần biết một tính năng nằm ở đâu và phụ thuộc gì.
---
# Phan Tich Cau Truc Repo

1. Bắt đầu từ gốc: liệt kê thư mục cấp một, file cấu hình và tài liệu gốc (README/AGENTS) để định vị entry point và các biên lớn trước khi đọc sâu.
2. Dùng `glob` theo loại file (mã nguồn, test, cấu hình, tài liệu) để đếm và khoanh vùng, tránh `read` lan man từng file ngay từ đầu.
3. Chọn các trục (file điều phối) nối nhiều thành phần — entry server, vòng lặp agent, registry công cụ — đọc chúng để dựng luồng chính, rồi mới đào vào nhánh cần trả lời.
4. Với mỗi thành phần chính ghi: trách nhiệm một câu, đầu vào/đầu ra, phụ thuộc ra ngoài (DB, mạng, tiến trình con) và điểm nối với thành phần khác kèm trích dẫn `file:dòng`.
5. Phân biệt đường đi thật trong mã với ý định trong tài liệu: tài liệu ghi khác mã thì ghi cả hai và đánh dấu lệch, không chọn một cách ngầm định.
6. Trả lời theo dạng bản đồ ngắn: gốc rễ -> thành phần -> phụ thuộc, kết thúc bằng các điểm cần đọc tiếp nếu người dùng muốn đào sâu; mọi khẳng định cấu trúc phải truy được về file cụ thể.
