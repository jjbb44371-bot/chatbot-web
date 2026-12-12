# Nhiệm vụ trình duyệt mẫu: Đọc trang cần JavaScript

> Kịch bản này là hướng dẫn mẫu để **bạn** giao việc cho coding agent dùng công cụ `browser_*` trên trang Code (`/code.html`). Mỗi kịch bản gồm: nhiệm vụ mẫu dán vào ô nhập, nhân trình duyệt nên chọn, trình tự công cụ mong đợi, và dấu hiệu hoàn thành. Nội dung trang thật do agent tự đọc qua `browser_snapshot` — kịch bản không khẳng định nội dung của bất kỳ trang nào.

## Nhân trình duyệt nên chọn

lightpanda hoặc obscura cho trang thường cần chạy JavaScript; chrome khi cần độ tương thích cao nhất. Khai rõ `engine` khi giao việc để agent không rơi xuống nhân mặc định không phù hợp.

## Nhiệm vụ mẫu (dán vào ô nhiệm vụ trên trang Code)

```
Dùng trình duyệt mở https://example.com (thay bằng URL trang cần JavaScript của bạn) bằng nhân lightpanda. Đọc nội dung hiển thị sau khi trang chạy xong và tóm tắt, nêu rõ phần nào trước đó trống nếu không có JavaScript.
```

## Trình tự công cụ mong đợi

1. `browser_open` với `engine: "lightpanda"` (hoặc obscura/chrome tùy máy có cài nhân nào).
2. `browser_snapshot` lấy cấu trúc trang sau khi nội dung đã hiển thị.
3. `browser_close`.

## Dấu hiệu hoàn thành

- Báo cáo nêu được nội dung chỉ xuất hiện sau khi chạy JavaScript, kèm nguồn là bản chụp cấu trúc.
- Nếu nhân đã chọn chưa cài, agent báo lỗi đúng tên nhân đó thay vì tự đổi nhân khác.

## Lưu ý an toàn

- Ở mode `ask`/`auto`, `browser_open` và `browser_act` sẽ hiện thẻ duyệt — đọc kỹ URL đích trước khi Duyệt.
- Không nhập mật khẩu thật, mã xác thực hay dữ liệu nhạy cảm vào trang qua kịch bản mẫu. Trang nội bộ/riêng tư bị chặn ở lớp mở trang (chống SSRF).
- Nếu máy chủ chưa cài nhân nào trong bốn nhân (chrome/lightpanda/obscura/h5i), agent sẽ báo rõ thay vì đoán nội dung trang — xem `docs/27-trinh-duyet-da-nhan.md`.
