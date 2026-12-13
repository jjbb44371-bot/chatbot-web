# Công cụ `subagent` — mở lượt agent con độc lập cho việc con khép kín

## Công việc phù hợp

Mở một lượt agent con độc lập, tự chứa, làm một việc con rồi trả kết quả tóm tắt về lượt chính. Dùng cho việc tách bạch rõ (lập bản đồ thư mục, rà một phần code, phân tích ảnh bằng model thị giác khác). Subagent con không có `memory`, không có `question`; nó tự mở được subagent của mình tới độ sâu cho phép (mặc định 3 tầng dưới lượt chính).

## Tham số chính

| Tham số | Ý nghĩa |
|---|---|
| `profile` | `build` (được sửa) / `plan` (chỉ phân tích) / `explore` (chỉ tìm/đọc), không cao hơn profile hiện tại |
| `task` (bắt buộc ở chế độ đơn) | Mô tả đầy đủ, tự chứa — subagent không thấy hội thoại hiện tại |
| `model` (tuỳ chọn) | Id model trong danh sách khả dụng khi việc con cần năng lực khác hẳn |
| `tasks` (tuỳ chọn) | Mảng `{profile, task, model?, name?}` chạy song song; số phần tử do model tự quyết theo khối lượng việc (mặc định tối đa 20 việc cùng lúc) |

## Hành vi quyền hạn theo 3 chế độ

Cổng quyền (`coding-agent/src/agent/permissions.js`) luôn áp lớp chặn cứng trước: file bí mật (`.env...`, `id_rsa`, thư mục `secrets`...) bị từ chối đọc/sửa ở mọi chế độ, và lệnh phá huỷ hệ thống bị chặn cứng. Ba chế độ người dùng chọn trên giao diện:

| Chế độ | Hành vi với công cụ này |
|---|---|
| Hỏi trước (`ask`) | Qua kiểm tra hạng profile: vượt cấp hoặc thiếu `task`/profile sai bị từ chối. Lượt gọi theo lô (`tasks`) qua cổng ngoài và được kiểm từng phần tử khi chạy thật. |
| Tự động có chặn (`auto`) | Giống `ask` (quyền chế độ không đổi thứ hạng subagent). |
| Chấp nhận tất cả (`accept`) | Giống nhau — thứ hạng profile vẫn áp dụng, `accept` không cho subagent con vượt cấp. |

Ngoài ra, profile `explore` và `plan` chỉ được đọc/phân tích: mọi công cụ sửa file hay chạy lệnh bị từ chối thẳng trong hai profile này, bất kể chế độ quyền.

## Ví dụ gọi

```json
{
  "name": "subagent",
  "arguments": { "profile": "explore", "task": "Liệt kê mọi file .test.js trong workspace và nêu command test của dự án." }
}
```

## Lưu ý và bẫy thường gặp

- Task phải tự chứa tuyệt đối: nhắc "như đã bàn ở trên" là vô nghĩa với subagent vì nó không thấy hội thoại này.
- Đừng giao việc nhỏ làm ngay được: chi phí mở subagent (ngữ cảnh riêng, vòng lặp riêng) lớn hơn lợi ích.
- Chỉ truyền `model` bằng id trong danh sách khả dụng ở ngữ cảnh hệ thống; tự chế id sẽ làm lượt con thất bại.
- Subagent trả kết quả tóm tắt, không tự động sửa file của lượt chính nếu profile con là `explore`/`plan`.
- `tasks` không có giới hạn cứng về số phần tử (mặc định tối đa 20 việc chạy song song; phần dư xếp hàng); việc dài vẫn nên chia bước tuần tự khi các bước phụ thuộc nhau.
- Độ sâu lồng mặc định 3 tầng dưới lượt chính. Chỉnh bằng `CHATBOT_MAX_SUBAGENT_SPAWN_DEPTH` (đặt 1 để tắt lồng); số việc song song chỉnh bằng `CHATBOT_MAX_CONCURRENT_SUBAGENTS`.
