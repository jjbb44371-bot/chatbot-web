---
name: viet-changelog
description: Viết changelog cho người đọc cuối từ các thay đổi thật đã kiểm chứng. Dùng khi người dùng nhờ cập nhật changelog, soạn ghi chú phát hành, hoặc tóm tắt thay đổi của một đợt làm việc.
---
# Viết changelog

1. Đọc các thay đổi thật trước (diff/commit liên quan) và định dạng file changelog hiện có nếu tồn tại; giữ nguyên cấu trúc nhóm và cách đánh số phiên bản ngày tháng của file.
2. Mỗi mục một dòng, viết cho người đọc cuối: điều đã đổi nhìn thấy được, không chép thông điệp commit kỹ thuật nguyên văn.
3. Nhóm theo quy ước file sẵn có (thường: Thêm mới / Sửa lỗi / Thay đổi / Nội bộ). Mục nội bộ (refactor, test) để cuối hoặc tách riêng tùy quy ước file.
4. Đánh dấu minh bạch phần chưa kiểm chứng: nếu chỉ dựa trên tên commit mà chưa đọc code, nêu trong báo cáo để người duyệt kiểm chứng, không ghi vào changelog như sự thật.
5. Không bịa số liệu (số lỗi giảm, tốc độ tăng) khi chưa đo; không đưa bí mật hay đường dẫn máy cá nhân vào mục changelog.
