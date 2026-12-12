# Công cụ `glob` — tìm file theo mẫu glob

## Công việc phù hợp

Tìm đường dẫn các file khớp mẫu (ví dụ `**/*.test.ts`) trong workspace, trả danh sách đường dẫn tương đối. Dùng để lập bản đồ repo, tìm test, tìm cấu hình mà không cần đoán tên thư mục.

## Tham số chính

| Tham số | Ý nghĩa |
|---|---|
| `pattern` (bắt buộc) | Mẫu glob, ví dụ `**/*.test.ts`, `coding-agent/src/**/*.js` |
| `path` | Thư mục con để tìm trong đó (mặc định gốc workspace) |
| `hidden` | `true` mới gồm file/thư mục ẩn bắt đầu bằng dấu chấm |
| `limit` | Số kết quả tối đa (mặc định 100) |

## Hành vi quyền hạn theo 3 chế độ

Cổng quyền (`coding-agent/src/agent/permissions.js`) luôn áp lớp chặn cứng trước: file bí mật (`.env...`, `id_rsa`, thư mục `secrets`...) bị từ chối đọc/sửa ở mọi chế độ, và lệnh phá huỷ hệ thống bị chặn cứng. Ba chế độ người dùng chọn trên giao diện:

| Chế độ | Hành vi với công cụ này |
|---|---|
| Hỏi trước (`ask`) | Tìm trong workspace: cho luôn. Thư mục đích ngoài workspace: chờ duyệt. |
| Tự động có chặn (`auto`) | Giống `ask` với đường ngoài workspace. |
| Chấp nhận tất cả (`accept`) | Tìm luôn, kể cả ngoài workspace (trừ đích là file bí mật). |

Ngoài ra, profile `explore` và `plan` chỉ được đọc/phân tích: mọi công cụ sửa file hay chạy lệnh bị từ chối thẳng trong hai profile này, bất kể chế độ quyền.

## Ví dụ gọi

```json
{
  "name": "glob",
  "arguments": { "pattern": "**/*.test.js", "limit": 50 }
}
```

## Lưu ý và bẫy thường gặp

- Mặc định **không** gồm file ẩn: tìm `.github/workflows/*.yml` hay `.env.example` phải đặt `hidden: true`.
- Mẫu quá rộng ở repo lớn làm tràn kết quả và ngữ cảnh: thu hẹp bằng `path` + hậu tố, tăng `limit` có chủ đích khi thật cần.
- Glob trả đường dẫn tồn tại, không đảm bảo nội dung đúng ý muốn — kết hợp `grep`/`read` để xác minh.
- Trong profile `explore`/`plan`, glob vẫn được phép (chỉ đọc).
