# Kịch bản mẫu dùng công cụ browser

Thư mục này gồm các kịch bản mẫu dạng Markdown để giao việc cho coding agent dùng bộ công cụ trình duyệt headless (`browser_open`, `browser_snapshot`, `browser_act`, `browser_screenshot`, `browser_close`) trên trang Code của dự án chính.

## Danh sách kịch bản

| File | Mục tiêu | Nhân gợi ý |
|---|---|---|
| `01-doc-trang-tai-lieu.md` | Mở và tóm tắt một trang tài liệu công khai | h5i (nhẹ nhất) |
| `02-dien-form-co-ban.md` | Điền và gửi một form cơ bản trên trang thử | h5i hoặc chrome |
| `03-trang-can-javascript.md` | Đọc trang cần chạy JavaScript để hiển thị nội dung | lightpanda/obscura, hoặc chrome |
| `04-chup-anh-man-hinh.md` | Mở trang và chụp ảnh màn hình làm bằng chứng | chrome (đầy đủ tương thích) |

## Cách dùng

1. Đảm bảo máy chủ đã cài ít nhất một nhân trình duyệt (hoặc đặt `BROWSER_EXECUTABLE`/`LIGHTPANDA_BIN`/`OBSCURA_BIN`/`H5I_BIN` trong `.env`) — xem `docs/27-trinh-duyet-da-nhan.md`.
2. Mở `/code.html` (đã đăng nhập), chọn profile explore hoặc build tùy kịch bản, mode `ask` để duyệt từng thao tác trình duyệt.
3. Mở một file kịch bản, chép khối "Nhiệm vụ mẫu" vào ô nhiệm vụ và gửi. Thay URL mẫu bằng URL công khai bạn muốn thử — không dùng trang nội bộ (bị chặn chống SSRF) và không nhập bí mật thật vào form.

Mã tham chiếu phần tử (`e0`, `e1`...) do `browser_open`/`browser_snapshot` trả về là thứ agent dùng để bấm/gõ ở `browser_act`; khi mã hết hạn, agent chụp lại trang trước khi thao tác tiếp.
