# Công cụ `browser` — nhóm công cụ trình duyệt headless đa nhân (browser_*)

## Công việc phù hợp

Mở trang bằng trình duyệt headless, chụp cấu trúc, click/gõ/điều hướng, chụp ảnh màn hình và đóng trang. Bốn nhân theo thứ tự auto: chrome → lightpanda → obscura → h5i; chọn tay nhân chưa cài sẽ lỗi rõ tên nhân đó chứ không tự rơi xuống nhân khác. Công cụ chỉ hiện khi máy chủ có ít nhất một nhân khả dụng. Chọn nhân hợp việc: h5i cho đọc trang/bấm link/form cơ bản (nhẹ nhất), lightpanda/obscura cho trang cần JavaScript, chrome cho tương thích cao nhất.

## Tham số chính

| Tham số | Ý nghĩa |
|---|---|
| `browser_open.url` (bắt buộc) | URL http/https cần mở |
| `browser_open.engine` | `auto` (mặc định) / `chrome` / `lightpanda` / `obscura` / `h5i` |
| `browser_snapshot.pageId` | Id trang từ `browser_open`, chụp lại cấu trúc hiện tại |
| `browser_act.pageId/action/ref/value` | `click`/`type` cần `ref` (e0, e1...) từ snapshot gần nhất; `navigate` dùng `value` là URL mới |
| `browser_screenshot.pageId` | Lưu PNG vào `screenshots/` trong workspace, trả đường dẫn để `read` tiếp |
| `browser_close.pageId` | Đóng một trang, hoặc toàn bộ trình duyệt nếu bỏ trống |

## Hành vi quyền hạn theo 3 chế độ

Cổng quyền (`coding-agent/src/agent/permissions.js`) luôn áp lớp chặn cứng trước: file bí mật (`.env...`, `id_rsa`, thư mục `secrets`...) bị từ chối đọc/sửa ở mọi chế độ, và lệnh phá huỷ hệ thống bị chặn cứng. Ba chế độ người dùng chọn trên giao diện:

| Chế độ | Hành vi với công cụ này |
|---|---|
| Hỏi trước (`ask`) | `browser_open`/`browser_act`: chờ duyệt. `browser_snapshot`/`browser_screenshot`/`browser_close`: chờ duyệt. |
| Tự động có chặn (`auto`) | `browser_open`/`browser_act`: chờ duyệt. `browser_snapshot`/`browser_screenshot`/`browser_close`: cho luôn. |
| Chấp nhận tất cả (`accept`) | Mọi thao tác trình duyệt cho luôn. |

Ngoài ra, profile `explore` và `plan` chỉ được đọc/phân tích: mọi công cụ sửa file hay chạy lệnh bị từ chối thẳng trong hai profile này, bất kể chế độ quyền.

## Ví dụ gọi

```json
{
  "name": "browser_open",
  "arguments": { "url": "https://example.com", "engine": "auto" }
}
```

## Lưu ý và bẫy thường gặp

- Ref (e0, e1...) chỉ đúng với snapshot gần nhất: click/gõ xong phải `browser_snapshot` lại trước thao tác tiếp theo trên phần tử mới.
- Trang nội bộ/IP riêng bị chặn điều hướng (chống SSRF/metadata) — đừng dùng browser mở trang quản trị nội bộ khi chính sách chặn.
- Chưa có nhân nào trên máy chủ thì báo rõ "cần một trong bốn nhân (chrome/lightpanda/obscura/h5i), đặt `BROWSER_EXECUTABLE`/`LIGHTPANDA_BIN`/`OBSCURA_BIN`/`H5I_BIN`" thay vì đoán nội dung trang.
- Đóng trang bằng `browser_close` khi xong việc để giải phóng tiến trình trình duyệt trên điện thoại/máy chủ yếu tài nguyên.
- Ảnh chụp màn hình lưu trong workspace: đọc lại bằng `read` chỉ hữu ích khi model hiện tại xem được ảnh.
