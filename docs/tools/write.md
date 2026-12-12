# Công cụ `write` — tạo file mới hoặc ghi đè toàn bộ nội dung

## Công việc phù hợp

Tạo file mới, hoặc ghi đè toàn bộ khi nội dung ngắn và đã chắc chắn thay thế hết. Với sửa một phần file có sẵn, `edit`/`patch` an toàn hơn vì diff nhỏ và duyệt được.

## Tham số chính

| Tham số | Ý nghĩa |
|---|---|
| `path` (bắt buộc) | File cần tạo/ghi đè, trong workspace |
| `content` (bắt buộc) | Toàn bộ nội dung mới |

## Hành vi quyền hạn theo 3 chế độ

Cổng quyền (`coding-agent/src/agent/permissions.js`) luôn áp lớp chặn cứng trước: file bí mật (`.env...`, `id_rsa`, thư mục `secrets`...) bị từ chối đọc/sửa ở mọi chế độ, và lệnh phá huỷ hệ thống bị chặn cứng. Ba chế độ người dùng chọn trên giao diện:

| Chế độ | Hành vi với công cụ này |
|---|---|
| Hỏi trước (`ask`) | Hiện diff/toàn bộ nội dung để duyệt trước khi ghi. |
| Tự động có chặn (`auto`) | Tự ghi trong workspace. |
| Chấp nhận tất cả (`accept`) | Tự ghi như `auto`. |

Ngoài ra, profile `explore` và `plan` chỉ được đọc/phân tích: mọi công cụ sửa file hay chạy lệnh bị từ chối thẳng trong hai profile này, bất kể chế độ quyền.

## Ví dụ gọi

```json
{
  "name": "write",
  "arguments": { "path": "docs/ghi-chu.md", "content": "# Ghi chú\n" }
}
```

## Lưu ý và bẫy thường gặp

- Ghi đè file dài mà không đọc lại là cách mất nội dung nhanh nhất: file tồn tại thì `read` trước, và cân nhắc `edit` thay vì `write`.
- Không có "hoàn tác" riêng cho write ngoài snapshot của phiên (undo/redo theo lượt) — đừng ghi đè file người dùng chưa commit mà chưa xem diff.
- Thư mục cha chưa có thường được tự tạo, nhưng đừng lạm dụng để sinh cây thư mục sâu không cần thiết.
- File bí mật bị chặn tuyệt đối ở mọi chế độ.
