# Công cụ `edit` — thay một đoạn văn bản trong file

## Công việc phù hợp

Sửa chính xác một vị trí trong file bằng cách thay `oldText` khớp duy nhất bằng `newText`. Đây là công cụ sửa mặc định: nhỏ, có thể duyệt theo diff, ít rủi ro hơn ghi đè toàn bộ file.

## Tham số chính

| Tham số | Ý nghĩa |
|---|---|
| `path` (bắt buộc) | File cần sửa, phải nằm trong workspace |
| `oldText` (bắt buộc) | Đoạn hiện tại phải khớp đúng văn bản |
| `newText` (bắt buộc) | Đoạn thay thế |
| `replaceAll` | `true` = thay mọi vị trí khớp; mặc định chỉ chấp nhận khớp đúng một lần |

## Hành vi quyền hạn theo 3 chế độ

Cổng quyền (`coding-agent/src/agent/permissions.js`) luôn áp lớp chặn cứng trước: file bí mật (`.env...`, `id_rsa`, thư mục `secrets`...) bị từ chối đọc/sửa ở mọi chế độ, và lệnh phá huỷ hệ thống bị chặn cứng. Ba chế độ người dùng chọn trên giao diện:

| Chế độ | Hành vi với công cụ này |
|---|---|
| Hỏi trước (`ask`) | Mọi lần sửa đều hiện diff để duyệt trước khi ghi; từ chối thì không ghi gì. |
| Tự động có chặn (`auto`) | Tự sửa trong workspace không cần hỏi (file bí mật và ngoài workspace vẫn bị chặn). |
| Chấp nhận tất cả (`accept`) | Tự sửa như `auto`, kể cả các sửa lớn trong workspace. |

Ngoài ra, profile `explore` và `plan` chỉ được đọc/phân tích: mọi công cụ sửa file hay chạy lệnh bị từ chối thẳng trong hai profile này, bất kể chế độ quyền.

## Ví dụ gọi

```json
{
  "name": "edit",
  "arguments": { "path": "src/server.js", "oldText": "const TTL = 3600 * 1000;", "newText": "const TTL = 1800 * 1000;" }
}
```

## Lưu ý và bẫy thường gặp

- Phải `read` file trước để lấy `oldText` nguyên văn gồm cả khoảng trắng/thụt dòng; tự biên lại từ trí nhớ là nguyên nhân trượt khớp số một.
- Mặc định `oldText` phải duy nhất: lỗi "khớp nhiều lần" nghĩa là cần mở rộng ngữ cảnh quanh đoạn đó, không phải bật `replaceAll` bừa.
- Bật `replaceAll: true` cho chuỗi ngắn/trùng lặp (ví dụ `"id"`) là cách nhanh nhất phá file; chỉ dùng khi đã grep xác nhận mọi vị trí đều cần thay.
- `oldText` rỗng hoặc `oldText == newText` là vô nghĩa và bị từ chối ở các tầng kiểm tra.
- Trong `explore`/`plan`, `edit` bị từ chối thẳng — muốn sửa thì chuyển profile `build`.
