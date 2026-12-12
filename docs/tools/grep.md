# Công cụ `grep` — tìm nội dung trong các file

## Công việc phù hợp

Tìm một chuỗi/mẫu regex trong toàn workspace, trả về `path:dòng:nội dung`. Dùng để lần theo một hàm, một biến môi trường, một thông báo lỗi hoặc định danh xuyên nhiều file.

## Tham số chính

| Tham số | Ý nghĩa |
|---|---|
| `pattern` (bắt buộc) | Regex, hoặc chuỗi nguyên văn khi `literal: true` |
| `path` | Thư mục con cần tìm (mặc định toàn workspace) |
| `include` | Chỉ tìm trong file khớp glob này, ví dụ `*.js` hoặc `src/**/*.test.ts` |
| `literal` | `true` = tìm nguyên văn, không diễn giải ký tự đặc biệt |
| `caseSensitive` | Mặc định không phân biệt hoa/thường; đặt `true` khi cần chính xác |
| `limit` | Số dòng kết quả tối đa (mặc định 100) |

## Hành vi quyền hạn theo 3 chế độ

Cổng quyền (`coding-agent/src/agent/permissions.js`) luôn áp lớp chặn cứng trước: file bí mật (`.env...`, `id_rsa`, thư mục `secrets`...) bị từ chối đọc/sửa ở mọi chế độ, và lệnh phá huỷ hệ thống bị chặn cứng. Ba chế độ người dùng chọn trên giao diện:

| Chế độ | Hành vi với công cụ này |
|---|---|
| Hỏi trước (`ask`) | Tìm trong workspace: cho luôn. Đường ngoài workspace: chờ duyệt. Đích là file bí mật: từ chối cứng. |
| Tự động có chặn (`auto`) | Giống `ask` với đường ngoài workspace. |
| Chấp nhận tất cả (`accept`) | Tìm luôn kể cả ngoài workspace, trừ file bí mật. |

Ngoài ra, profile `explore` và `plan` chỉ được đọc/phân tích: mọi công cụ sửa file hay chạy lệnh bị từ chối thẳng trong hai profile này, bất kể chế độ quyền.

## Ví dụ gọi

```json
{
  "name": "grep",
  "arguments": { "pattern": "parseCodingCommandFile", "include": "*.js", "literal": true }
}
```

## Lưu ý và bẫy thường gặp

- Chuỗi chứa ký tự regex (`.`, `*`, `(`, `[`) mà quên đặt `literal: true` sẽ ra kết quả sai hoặc lỗi regex — khi tìm literal như tên hàm có `_` thì thường ổn, còn tìm cả dấu chấm trong tên file thì phải literal.
- Kết quả bị cắt theo `limit` mà không có dấu hiệu rõ ở mọi GUI: tăng limit và thu hẹp `include` thay vì đọc tràn.
- Grep tìm văn bản, không hiểu ngữ nghĩa: tìm "nơi xử lý lỗi" bằng vài từ khoá khác nhau sẽ đáng tin hơn một mẫu dài duy nhất.
- File nhị phân và file rất lớn có thể bị bỏ qua/không đọc — kết quả trống không đồng nghĩa thông tin không tồn tại ở dạng khác.
