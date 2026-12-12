# Công cụ `shell-pty` — chạy lệnh shell dưới PTY thật (mặc định)

## Công việc phù hợp

Chạy lệnh trong workspace dưới terminal giả lập thật (PTY): chương trình thấy `isatty`, có màu sắc và tương tác qua stdin; output được làm sạch mã ANSI trước khi trả. Dùng cho test/lint/build, lệnh git đọc, tương tác cần terminal thật. Đây là bản chất của công cụ `shell` khi `pty: true` (mặc định).

## Tham số chính

| Tham số | Ý nghĩa |
|---|---|
| `command` (bắt buộc) | Tên chương trình, ví dụ `npm` |
| `args` | Mảng tham số, ví dụ `["test"]` (tránh nối chuỗi shell tự chế) |
| `workdir` | Thư mục con trong workspace (mặc định gốc) — ngoài workspace bị từ chối |
| `timeout` | Mệnh lệnh chờ tối đa ms (mặc định 120000, tối đa 600000) |
| `pty` | `true` (mặc định) = PTY; `false` = chạy qua pipe |
| `background` | Liên quan shell nền, xem `shell-background.md` |

## Hành vi quyền hạn theo 3 chế độ

Cổng quyền (`coding-agent/src/agent/permissions.js`) luôn áp lớp chặn cứng trước: file bí mật (`.env...`, `id_rsa`, thư mục `secrets`...) bị từ chối đọc/sửa ở mọi chế độ, và lệnh phá huỷ hệ thống bị chặn cứng. Ba chế độ người dùng chọn trên giao diện:

| Chế độ | Hành vi với công cụ này |
|---|---|
| Hỏi trước (`ask`) | Mọi lệnh đều chờ duyệt, trừ lệnh chạm đường dẫn ngoài workspace `../`/tuyệt đối cũng chờ duyệt (riêng). Lệnh phá huỷ hệ thống bị chặn cứng. |
| Tự động có chặn (`auto`) | Chỉ allowlist kiểm tra thường nhật chạy luôn (`npm test`, `npm run check`, `npm run build`, `npm run lint`, `node --check`, `node --test`, `git status/diff/log/show`, `ls`, `pwd`, `cat`); còn lại chờ duyệt. Lệnh xoá (`rm`, `find -delete`, `shred`) trong workspace vẫn chờ duyệt. |
| Chấp nhận tất cả (`accept`) | Chạy mọi lệnh trong workspace không cần hỏi, trừ chặn cứng hệ thống (xoá gốc, `sudo`, `curl|sh`, `mkfs`, fork bomb...). |

Ngoài ra, profile `explore` và `plan` chỉ được đọc/phân tích: mọi công cụ sửa file hay chạy lệnh bị từ chối thẳng trong hai profile này, bất kể chế độ quyền.

## Ví dụ gọi

```json
{
  "name": "shell",
  "arguments": { "command": "npm", "args": ["run", "check"], "pty": true, "timeout": 180000 }
}
```

## Lưu ý và bẫy thường gặp

- Không dùng shell để sửa nội dung file (`sed -i`, `echo > file`): sửa file chỉ qua `edit`/`write`/`patch` để có diff duyệt được và qua cổng quyền đúng.
- Truyền `command` + `args` tách riêng thay vì một chuỗi lệnh dài: giảm lỗi quoting và giúp cổng quyền soi được đường dẫn.
- Lệnh tương tác thật (REPL, npm init hỏi đáp) cần PTY và thường là việc nền — kết hợp `shell_write`.
- Output bị cap và ANSI bịstrip; lỗi dài hãy chuyển hướng ra file trong workspace rồi `read` từng phần.
- Đừng chạy hai tiến trình giữ cùng cổng 8080 (dev + start) — tiến trình sau sẽ chết vì bận cổng, không phải vì code lỗi.
