# Công cụ `skill` — nạp hướng dẫn của một kỹ năng theo id

## Công việc phù hợp

Nạp toàn bộ `SKILL.md` của một skill theo id khi nhiệm vụ khớp mô tả skill (danh sách skill có trong ngữ cảnh workspace). Với skill MCP dạng `<server>:<skill>` có thể kèm `ref` để đọc file đi kèm. Đây là cơ chế progressive disclosure: chỉ nạp khi cần, không nhồi mọi skill vào ngữ cảnh từ đầu.

## Tham số chính

| Tham số | Ý nghĩa |
|---|---|
| `id` (bắt buộc) | Id skill, ví dụ `viet-test` hoặc `<server>:<skill>` của MCP |
| `ref` | Chỉ cho skill MCP: đường dẫn file kèm cần đọc, ví dụ `references/guide.md` |

## Hành vi quyền hạn theo 3 chế độ

Cổng quyền (`coding-agent/src/agent/permissions.js`) luôn áp lớp chặn cứng trước: file bí mật (`.env...`, `id_rsa`, thư mục `secrets`...) bị từ chối đọc/sửa ở mọi chế độ, và lệnh phá huỷ hệ thống bị chặn cứng. Ba chế độ người dùng chọn trên giao diện:

| Chế độ | Hành vi với công cụ này |
|---|---|
| Hỏi trước (`ask`) | Cho luôn cả ba chế độ và mọi profile (`build`/`plan`/`explore`), kể cả subagent con. |
| Tự động có chặn (`auto`) | Cho luôn. |
| Chấp nhận tất cả (`accept`) | Cho luôn. |

Ngoài ra, profile `explore` và `plan` chỉ được đọc/phân tích: mọi công cụ sửa file hay chạy lệnh bị từ chối thẳng trong hai profile này, bất kể chế độ quyền.

## Ví dụ gọi

```json
{
  "name": "skill",
  "arguments": { "id": "viet-test-node" }
}
```

## Lưu ý và bẫy thường gặp

- `name` trong frontmatter phải trùng tên thư mục skill (kebab-case không dấu); đặt sai làm skill không nạp được hoặc không khớp id.
- `description` một câu phải nói rõ việc + khi nào dùng; description mơ hồ khiến agent không chọn đúng skill.
- Nạp skill xong vẫn phải tuân cổng quyền: skill chỉ là hướng dẫn, không cấp thêm quyền sửa file/chạy lệnh.
- File kèm trong `references/` của skill thường nạp theo `ref` chỉ với skill MCP; với skill thư mục thường, đọc tiếp bằng `read` theo đường dẫn được skill nhắc tới khi thật cần.
