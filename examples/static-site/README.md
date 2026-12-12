# Ví dụ static-site

Trang tĩnh nhỏ nhất có thể: một file HTML, một CSS, một JS vanilla — không build, không framework, không máy chủ.

## Cách mở

Mở trực tiếp file `index.html` bằng trình duyệt (double-click hoặc kéo thả). Trang hoạt động hoàn toàn phía client.

## Nội dung

- `index.html` — khung trang tiếng Việt, có `viewport` cho điện thoại, liên kết CSS/JS tương đối.
- `style.css` — bố cục thẻ căn giữa, nút bấm đủ lớn trên điện thoại, tự thích nghi sáng/tối theo `prefers-color-scheme`.
- `app.js` — thêm/xóa việc trong bộ nhớ trang bằng DOM thuần (không thư viện ngoài, không gửi dữ liệu đi đâu).

## Thử nhanh

1. Mở `index.html`, gõ một việc rồi bấm Thêm — việc xuất hiện dưới danh sách và dòng "Chưa có việc nào" biến mất.
2. Bấm Xóa cạnh một việc để loại bỏ.
3. Thu nhỏ cửa sổ trình duyệt xuống bề rộng điện thoại: bố cục co lại trong thẻ, hàng nhập liệu vẫn bấm được.

## Ghi chú

Đây là mẫu tham khảo về cấu trúc thư mục tĩnh (giống vai trò của `public/` trong dự án chính: chỉ có file tĩnh mới được phục vụ ra trình duyệt), không phải một tính năng của chatbot.
