# Công cụ `shell-background` — chạy lệnh nền và theo dõi/dừng/job tương tác

## Công việc phù hợp

Chạy lệnh dài (build/test/serving) theo kiểu nền: nhận `jobId` ngay rồi theo dõi bằng `shell_status`, dừng bằng `shell_kill`, gửi dữ liệu vào stdin bằng `shell_write`. Bản chất vẫn là công cụ `shell` với `background: true`, cộng ba công cụ quản lý job theo `jobId`.

## Tham số chính

| Tham số | Ý nghĩa |
|---|---|
| `shell.background: true` | Chạy nền, trả `jobId` ngay thay vì chờ xong |
| `shell_status.jobId` | Xem trạng thái/output mới nhất của job |
| `shell_kill.jobId` | Dừng job/theme tiến trình nền đó |
| `shell_write.jobId` + `input` | Ghi vào stdin của tiến trình (thường kèm dấu xuống dòng) |

## Hành vi quyền hạn theo 3 chế độ

Cổng quyền (`coding-agent/src/agent/permissions.js`) luôn áp lớp chặn cứng trước: file bí mật (`.env...`, `id_rsa`, thư mục `secrets`...) bị từ chối đọc/sửa ở mọi chế độ, và lệnh phá huỷ hệ thống bị chặn cứng. Ba chế độ người dùng chọn trên giao diện:

| Chế độ | Hành vi với công cụ này |
|---|---|
| Hỏi trước (`ask`) | Lệnh nền vẫn qua cổng quyền của `shell` khi khởi tạo; các thao tác `shell_status`/`shell_kill`/`shell_write` được cho luôn theo `jobId` thuộc tài khoản chủ sở hữu. |
| Tự động có chặn (`auto`) | Như `ask` ở bước khởi tạo (ngoài allowlist thì chờ duyệt). Quản lý job cho luôn. |
| Chấp nhận tất cả (`accept`) | Khởi tạo tự động; quản lý job cho luôn. |

Ngoài ra, profile `explore` và `plan` chỉ được đọc/phân tích: mọi công cụ sửa file hay chạy lệnh bị từ chối thẳng trong hai profile này, bất kể chế độ quyền.

## Ví dụ gọi

```json
{
  "name": "shell",
  "arguments": { "command": "npm", "args": ["run", "dev"], "background": true }
}
```

## Lưu ý và bẫy thường gặp

- `jobId` gắn với tài khoản sở hữu: dùng jobId của phiên khác sẽ không thấy/không điều khiển được.
- Đừng quên `shell_kill` khi không cần nữa; job nền treo chiếm cổng/cửa sổ tài nguyên, đặc biệt là server dev giữ cổng 8080.
- `shell_write` gửi nguyên văn vào stdin: thiếu dấu xuống dòng thì chương trình chờ nhập sẽ không "nghe" thấy dòng đã gõ.
- Poll `shell_status` thưa vừa phải; vòng lặp gọi liên tục làm mờ ngữ cảnh và tốn quota model.
- Lệnh ngắn xong trong vài giây thì chạy chờ bình thường, không cần nền.
