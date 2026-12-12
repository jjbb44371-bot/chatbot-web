# Công cụ `patch` — áp vá nhiều file trong một lần

## Công việc phù hợp

Áp một bản vá theo định dạng `*** Begin Patch ... *** End Patch` gồm nhiều Add/Update/Delete file trong một lần gọi và duyệt một lần. Hợp khi thay đổi liên kết nhiều file phải khớp nhau (đổi chữ ký hàm + nơi gọi + test).

## Tham số chính

| `patch` (bắt buộc) | Toàn bộ bản vá: `*** Add File: <path>` kèm dòng bắt đầu `+`; `*** Update File: <path>` với khối `@@` gồm dòng ngữ cảnh, `-` dòng cũ, `+` dòng mới; `*** Delete File: <path>` |

## Hành vi quyền hạn theo 3 chế độ

Cổng quyền (`coding-agent/src/agent/permissions.js`) luôn áp lớp chặn cứng trước: file bí mật (`.env...`, `id_rsa`, thư mục `secrets`...) bị từ chối đọc/sửa ở mọi chế độ, và lệnh phá huỷ hệ thống bị chặn cứng. Ba chế độ người dùng chọn trên giao diện:

| Chế độ | Hành vi với công cụ này |
|---|---|
| Hỏi trước (`ask`) | Toàn bộ bản vá hiện để duyệt một lần; mỗi file đích đều phải trong workspace và không phải file bí mật, nếu không bị từ chối cả bản vá. |
| Tự động có chặn (`auto`) | Tự áp trong workspace nếu mọi mục tiêu hợp lệ. |
| Chấp nhận tất cả (`accept`) | Tự áp như `auto`. |

Ngoài ra, profile `explore` và `plan` chỉ được đọc/phân tích: mọi công cụ sửa file hay chạy lệnh bị từ chối thẳng trong hai profile này, bất kể chế độ quyền.

## Ví dụ gọi

```json
{
  "name": "patch",
  "arguments": { "patch": "*** Begin Patch\n*** Update File: src/a.js\n@@\n const x = 1;\n-const y = 2;\n+const y = 3;\n*** End Patch" }
}
```

## Lưu ý và bẫy thường gặp

- Định dạng nghiêm ngặt: thiếu `*** Begin Patch`/`*** End Patch`, hoặc dòng thêm vào file mới không có tiền tố `+`, là bị từ chối "patch rỗng hoặc không đúng định dạng".
- Khối `@@` cần dòng ngữ cảnh khớp nguyên văn với file hiện tại; đã đọc file ở trạng thái cũ mà file vừa đổi là trượt ngữ cảnh.
- Một mục tiêu ngoài workspace hoặc bí mật làm hỏng cả bản vá (fail-fast theo từng mục tiêu) — đừng trộn file cần duyệt đặc biệt vào cùng patch.
- Với thay đổi một file nhỏ, `edit` vẫn dễ duyệt hơn; chỉ dùng `patch` khi nhiều file phải nhất quán.
