# Nhiệm vụ trình duyệt mẫu: Điền một form cơ bản trên trang thử

> Kịch bản này là hướng dẫn mẫu để **bạn** giao việc cho coding agent dùng công cụ `browser_*` trên trang Code (`/code.html`). Mỗi kịch bản gồm: nhiệm vụ mẫu dán vào ô nhập, nhân trình duyệt nên chọn, trình tự công cụ mong đợi, và dấu hiệu hoàn thành. Nội dung trang thật do agent tự đọc qua `browser_snapshot` — kịch bản không khẳng định nội dung của bất kỳ trang nào.

## Nhân trình duyệt nên chọn

h5i cho form đơn giản; chuyển sang chrome nếu form dùng JavaScript phức tạp hoặc chọn tay h5i mà mã phần tử không khớp.

## Nhiệm vụ mẫu (dán vào ô nhiệm vụ trên trang Code)

```
Dùng trình duyệt mở trang form thử nghiệm tại https://example.com (thay bằng URL trang thử của bạn). Điền trường tên bằng văn bản 'nguoi-dung-thu', gửi form, rồi báo kết quả hiển thị sau khi gửi. Dừng và hỏi tôi nếu trang yêu cầu mật khẩu hay mã xác thực.
```

## Trình tự công cụ mong đợi

1. `browser_open` trang form.
2. `browser_snapshot` để lấy mã tham chiếu các ô nhập và nút gửi.
3. `browser_act` với action type vào đúng mã ô tên, rồi action submit/click nút gửi.
4. `browser_snapshot` lần nữa để đọc kết quả sau gửi.
5. `browser_close`.

## Dấu hiệu hoàn thành

- Có ảnh chụp/bản chụp sau khi gửi cho thấy kết quả. 
- Không nhập mật khẩu thật; gặp bước yêu cầu bí mật thì agent dừng hỏi thay vì tự điền.

## Lưu ý an toàn

- Ở mode `ask`/`auto`, `browser_open` và `browser_act` sẽ hiện thẻ duyệt — đọc kỹ URL đích trước khi Duyệt.
- Không nhập mật khẩu thật, mã xác thực hay dữ liệu nhạy cảm vào trang qua kịch bản mẫu. Trang nội bộ/riêng tư bị chặn ở lớp mở trang (chống SSRF).
- Nếu máy chủ chưa cài nhân nào trong bốn nhân (chrome/lightpanda/obscura/h5i), agent sẽ báo rõ thay vì đoán nội dung trang — xem `docs/27-trinh-duyet-da-nhan.md`.
