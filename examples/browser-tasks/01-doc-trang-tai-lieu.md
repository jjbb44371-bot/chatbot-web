# Nhiệm vụ trình duyệt mẫu: Đọc một trang tài liệu công khai

> Kịch bản này là hướng dẫn mẫu để **bạn** giao việc cho coding agent dùng công cụ `browser_*` trên trang Code (`/code.html`). Mỗi kịch bản gồm: nhiệm vụ mẫu dán vào ô nhập, nhân trình duyệt nên chọn, trình tự công cụ mong đợi, và dấu hiệu hoàn thành. Nội dung trang thật do agent tự đọc qua `browser_snapshot` — kịch bản không khẳng định nội dung của bất kỳ trang nào.

## Nhân trình duyệt nên chọn

h5i — nhẹ nhất, đủ cho việc chỉ đọc tài liệu và bấm liên kết. Nếu trang không hiển thị đúng bằng h5i, đổi sang lightpanda/obscura.

## Nhiệm vụ mẫu (dán vào ô nhiệm vụ trên trang Code)

```
Mở lại bằng trình duyệt trang https://example.com và tóm tắt trang này gồm những phần chính nào. Chỉ đọc, không điền hay gửi form nào. Báo cáo tiêu đề trang và tối đa 5 gạch đầu dòng nội dung chính.
```

## Trình tự công cụ mong đợi

1. `browser_open` với `engine: "h5i"` và URL trang.
2. `browser_snapshot` nếu cần chụp lại cấu trúc trang kèm mã phần tử.
3. `browser_close` khi đã đọc xong.

## Dấu hiệu hoàn thành

- Báo cáo có tiêu đề trang và các phần chính trích từ bản chụp cấu trúc, không bịa nội dung ngoài trang.
- Không có thao tác điền form/gửi dữ liệu nào ở lượt này.

## Lưu ý an toàn

- Ở mode `ask`/`auto`, `browser_open` và `browser_act` sẽ hiện thẻ duyệt — đọc kỹ URL đích trước khi Duyệt.
- Không nhập mật khẩu thật, mã xác thực hay dữ liệu nhạy cảm vào trang qua kịch bản mẫu. Trang nội bộ/riêng tư bị chặn ở lớp mở trang (chống SSRF).
- Nếu máy chủ chưa cài nhân nào trong bốn nhân (chrome/lightpanda/obscura/h5i), agent sẽ báo rõ thay vì đoán nội dung trang — xem `docs/27-trinh-duyet-da-nhan.md`.
