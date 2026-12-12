# Công cụ `execute` — chạy đoạn JavaScript gọi tools.* trong một lượt

## Công việc phù hợp

Chạy một đoạn JS (thân hàm async) gọi các công cụ qua đối tượng `tools` (`read/glob/grep/edit/write/patch/shell/websearch/webfetch`) và trả về giá trị `return`. Giá trị chính là lọc/đếm/tổng hợp nhiều bước mà không nạp từng kết quả trung gian vào ngữ cảnh của model.

## Tham số chính

| Tham số | Ý nghĩa |
|---|---|
| `code` (bắt buộc) | Thân hàm async dùng `tools`, ví dụ `const f = await tools.glob({pattern:'**/*.js'}); return f.split('\\n').length;` |
| `timeout` | ms, mặc định 120000, tối đa 300000 |

## Hành vi quyền hạn theo 3 chế độ

Cổng quyền (`coding-agent/src/agent/permissions.js`) luôn áp lớp chặn cứng trước: file bí mật (`.env...`, `id_rsa`, thư mục `secrets`...) bị từ chối đọc/sửa ở mọi chế độ, và lệnh phá huỷ hệ thống bị chặn cứng. Ba chế độ người dùng chọn trên giao diện:

| Chế độ | Hành vi với công cụ này |
|---|---|
| Hỏi trước (`ask`) | Mọi `execute` đều chờ duyệt; từng lời gọi `tools.*` bên trong vẫn qua cổng quyền riêng như thường. |
| Tự động có chặn (`auto`) | Cho chạy; các `tools.*` bên trong vẫn bị cổng quyền soi từng cái (file bí mật, ngoài workspace, lệnh lạ...). |
| Chấp nhận tất cả (`accept`) | Cho chạy như `auto`; chặn cứng bên trong vẫn áp dụng. |

Ngoài ra, profile `explore` và `plan` chỉ được đọc/phân tích: mọi công cụ sửa file hay chạy lệnh bị từ chối thẳng trong hai profile này, bất kể chế độ quyền.

## Ví dụ gọi

```json
{
  "name": "execute",
  "arguments": { "code": "const files = await tools.glob({ pattern: \"**/*.js\" }); return files.split(\"\\n\").filter(Boolean).length;" }
}
```

## Lưu ý và bẫy thường gặp

- Không có `require`/`process`/`fs`/mạng trực tiếp trong sandbox của `execute`: muốn thao tác hệ thống thật thì gọi `tools.shell`, muốn đọc web thì `tools.webfetch`.
- Mỗi `tools.*` trả về **chuỗi** kết quả (tác giả phải tự parse khi cần cấu trúc); đừng giả định trả về object.
- `execute` không phải đường vòng qua cổng quyền: sửa file/chạy lệnh bên trong vẫn bị duyệt/chặn y như gọi trực tiếp.
- Đoạn code dài khó debug: tách bước, `return` giá trị nhỏ và rõ, tránh vòng lặp vô hạn (vẫn bị timeout cắt).
