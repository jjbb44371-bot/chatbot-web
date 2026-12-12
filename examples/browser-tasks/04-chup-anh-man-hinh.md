# Nhiệm vụ trình duyệt mẫu: Chụp ảnh màn hình làm bằng chứng

> Kịch bản này là hướng dẫn mẫu để **bạn** giao việc cho coding agent dùng công cụ `browser_*` trên trang Code (`/code.html`). Mỗi kịch bản gồm: nhiệm vụ mẫu dán vào ô nhập, nhân trình duyệt nên chọn, trình tự công cụ mong đợi, và dấu hiệu hoàn thành. Nội dung trang thật do agent tự đọc qua `browser_snapshot` — kịch bản không khẳng định nội dung của bất kỳ trang nào.

## Nhân trình duyệt nên chọn

chrome — tương thích đầy đủ nhất cho ảnh chụp. Lưu ý nhân h5i dạng wrapper có thể không hỗ trợ chụp qua CLI; khi đó hãy dùng snapshot hoặc một nhân CDP.

## Nhiệm vụ mẫu (dán vào ô nhiệm vụ trên trang Code)

```
Dùng trình duyệt mở https://example.com (thay bằng URL bạn muốn lưu bằng chứng) bằng nhân chrome, chụp ảnh màn hình trang, rồi báo đường dẫn file ảnh trong workspace. Chỉ chụp, không điền form hay bấm nút nào khác ngoài điều hướng tới trang.
```

## Trình tự công cụ mong đợi

1. `browser_open` với `engine: "chrome"`.
2. `browser_screenshot` để tạo file ảnh trong workspace.
3. `browser_close`.

## Dấu hiệu hoàn thành

- Có file ảnh tồn tại tại đường dẫn đã báo trong workspace và mở xem được.
- Báo cáo nêu rõ nhân đã dùng; nếu nhân chrome chưa cài thì báo lỗi cụ thể thay vì tạo ảnh giả.

## Lưu ý an toàn

- Ở mode `ask`/`auto`, `browser_open` và `browser_act` sẽ hiện thẻ duyệt — đọc kỹ URL đích trước khi Duyệt.
- Không nhập mật khẩu thật, mã xác thực hay dữ liệu nhạy cảm vào trang qua kịch bản mẫu. Trang nội bộ/riêng tư bị chặn ở lớp mở trang (chống SSRF).
- Nếu máy chủ chưa cài nhân nào trong bốn nhân (chrome/lightpanda/obscura/h5i), agent sẽ báo rõ thay vì đoán nội dung trang — xem `docs/27-trinh-duyet-da-nhan.md`.
