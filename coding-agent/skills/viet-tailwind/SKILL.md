---
name: viet-tailwind
description: Viết và sửa giao diện bằng Tailwind CSS đúng cấu hình sẵn có của dự án mà không thêm thư viện hay tự chế token. Dùng khi người dùng nhờ dựng khung trang, sửa lớp giao diện, làm responsive hoặc đồng bộ phong cách với trang hiện có.
---
# Viet Tailwind

1. Đọc cấu hình Tailwind hiện có (tailwind.config / lớp @tailwind / CDN) và hai trang gần nhất cùng dòng giao diện trước khi viết; dùng lại token, màu, bo góc, khoảng cách sẵn có.
2. Viết class theo thứ tự quy ước của dự án nếu có; không phát minh tên class tự chế và không ghi CSS thuần khi dự án đã dùng Tailwind cho phần đó.
3. Dựng responsive theo mobile-first: bố cục một cột trên điện thoại rồi mới mở rộng điểm ngắt `sm/md/lg`; kiểm tra các hàng ngang/nút bấm có tràn màn hình ở bề ngang 360px không.
4. Trạng thái tương tác phải đủ các lớp cần thiết: hover/focus/disabled và trạng thái đang tải khi có hành động; nút icon-only phải có nhãn truy cập (`aria-label`).
5. Không đổi cấu trúc HTML ngoài phạm vi được nhờ; tách thay đổi giao diện khỏi thay đổi logic trong cùng một lượt sửa.
6. Chạy kiểm tra sẵn có của dự án sau sửa, và (khi khả thi) chụp màn hình ở một bề ngang điện thoại và một bề ngang desktop để đối chiếu bố cục.
