---
name: quan-ly-phien-ban
description: Quản lý phiên bản theo mẫu semver và kỷ luật phát hành. Dùng khi người dùng nhờ tăng phiên bản, đánh dấu phát hành, hoặc kiểm tra mức thay đổi có phá tương thích không.
---
# Quản lý phiên bản

1. Trước khi tăng số, đọc quy ước hiện tại của dự án (package.json, changelog, tag gần nhất) và theo đúng nơi khai phiên bản đang dùng — không tự invent nguồn sự thật thứ hai.
2. Phân loại thay đổi để quyết mức tăng theo SemVer: hành vi công khai đổi không tương thích ngược → major; thêm tính năng tương thích ngược → minor; sửa lỗi → patch.
3. Tăng đúng một chỗ khai nguồn sự thật; nếu dự án có nhiều chỗ khai (lockfile, tài liệu), nêu rõ chỗ nào phải khớp theo.
4. Kiểm tra việc đi kèm: changelog có mục mới chưa, ghi chú phát hành có nêu thay đổi phá tương thích không.
5. Không tự tạo tag hay phát hành khi chưa được duyệt; chỉ chuẩn bị và liệt kê các bước còn thiếu.
