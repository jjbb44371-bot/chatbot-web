# Công cụ `question` — hỏi người dùng chọn hướng đi

## Công việc phù hợp

Hỏi người dùng một câu khi thật sự thiếu thông tin quyết định sẽ làm sai hướng (chọn giữa hai cách có đánh đổi rõ). Kèm tối đa 4 lựa chọn cụ thể bấm được; người dùng cũng gõ tự do. Chỉ lượt chính mới được gọi (subagent con không có công cụ này).

## Tham số chính

| Tham số | Ý nghĩa |
|---|---|
| `question` (bắt buộc) | Câu hỏi ngắn gọn gửi người dùng |
| `options` | Tối đa 4 lựa chọn ngắn, cụ thể, loại trừ lẫn nhau |

## Hành vi quyền hạn theo 3 chế độ

Cổng quyền (`coding-agent/src/agent/permissions.js`) luôn áp lớp chặn cứng trước: file bí mật (`.env...`, `id_rsa`, thư mục `secrets`...) bị từ chối đọc/sửa ở mọi chế độ, và lệnh phá huỷ hệ thống bị chặn cứng. Ba chế độ người dùng chọn trên giao diện:

| Chế độ | Hành vi với công cụ này |
|---|---|
| Hỏi trước (`ask`) | Luôn được phép gọi (không qua thẻ duyệt sửa file), ở cả ba chế độ quyền. |
| Tự động có chặn (`auto`) | Luôn được phép. |
| Chấp nhận tất cả (`accept`) | Luôn được phép. |

Ngoài ra, profile `explore` và `plan` chỉ được đọc/phân tích: mọi công cụ sửa file hay chạy lệnh bị từ chối thẳng trong hai profile này, bất kể chế độ quyền.

## Ví dụ gọi

```json
{
  "name": "question",
  "arguments": { "question": "Giữ nguyên cấu trúc thư mục cũ hay tách src/services?", "options": ["Giữ nguyên", "Tách services"] }
}
```

## Lưu ý và bẫy thường gặp

- Đừng lạm dụng: hỏi khi có thể tự quyết bằng nguyên tắc rõ ràng (đọc file, chạy test) thì tự làm và nêu giả định, chỉ hỏi khi hai hướng đều hợp lệ nhưng hệ quả khác hẳn.
- Một câu một việc: gộp nhiều quyết định vào một `question` làm người dùng khó trả lời và model khó dùng kết quả.
- Lựa chọn phải cụ thể và khả thi; "cả hai" mơ hồ khiến đáp án không dùng được.
- Trong dự án này, quy tắc tràn là chỉ dùng công cụ hỏi tương tác khi người dùng yêu cầu tường minh ở luồng chat thông thường — trong coding agent, `question` là công cụ hợp lệ khi thiếu thông tin quyết định, nhưng vẫn theo nguyên tắc trên.
