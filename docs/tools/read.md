# Công cụ `read` — đọc file/thư mục/ảnh/PDF trong workspace

## Công việc phù hợp

Đọc một file (kèm số dòng) hoặc liệt kê một thư mục khi path là thư mục; đọc ảnh để model thị giác xem và PDF để trích text. Dùng làm bước đầu tiên trước khi sửa bất cứ file nào để lấy đúng nội dung hiện tại.

## Tham số chính

| Tham số | Ý nghĩa |
|---|---|
| `path` (bắt buộc) | Đường dẫn tương đối trong workspace, hoặc đường dẫn ngoài workspace nếu được duyệt |
| `offset` | Dòng bắt đầu, 1-based, cho file dài |
| `limit` | Số dòng tối đa một lần đọc (mặc định 2000) |

## Hành vi quyền hạn theo 3 chế độ

Cổng quyền (`coding-agent/src/agent/permissions.js`) luôn áp lớp chặn cứng trước: file bí mật (`.env...`, `id_rsa`, thư mục `secrets`...) bị từ chối đọc/sửa ở mọi chế độ, và lệnh phá huỷ hệ thống bị chặn cứng. Ba chế độ người dùng chọn trên giao diện:

| Chế độ | Hành vi với công cụ này |
|---|---|
| Hỏi trước (`ask`) | Đọc trong workspace: cho luôn. Đọc ngoài workspace: hiện thẻ duyệt approve/deny. |
| Tự động có chặn (`auto`) | Giống `ask`: đọc ngoài workspace vẫn phải duyệt. |
| Chấp nhận tất cả (`accept`) | Đọc luôn cả ngoài workspace không cần hỏi (trừ file bí mật vẫn bị chặn cứng). |

Ngoài ra, profile `explore` và `plan` chỉ được đọc/phân tích: mọi công cụ sửa file hay chạy lệnh bị từ chối thẳng trong hai profile này, bất kể chế độ quyền.

## Ví dụ gọi

```json
{
  "name": "read",
  "arguments": { "path": "src/server.js", "offset": 340, "limit": 120 }
}
```

## Lưu ý và bẫy thường gặp

- Không đọc file bí mật (`.env`, khóa SSH, thư mục `secrets`): cổng quyền từ chối cứng, đừng cố vòng qua shell (`cat .env`) vì shell cũng bị soi đường dẫn ra ngoài workspace ở `ask`/`auto`.
- File dài: đọc theo từng trang bằng `offset`/`limit`, đừng đọc một lần cả file lớn rồi "quên" vào ngữ cảnh.
- Chỉnh sửa phải dựa trên nội dung vừa đọc; đọc xong nhưng sửa file đã đổi ở giữa chừng dễ làm `edit` trượt — đọc lại khi nghi ngờ.
- Đọc ảnh/PDF cần model có năng lực tương ứng; nếu model không đọc được ảnh, kết quả trả về không giúp ích gì (xem tài liệu kỹ năng xử lý ảnh bằng model).
