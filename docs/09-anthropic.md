# 09 — Anthropic (Messages API gốc)

## Vì sao Anthropic đi đường riêng

Trong `classifyProvider()` (`coding-agent/src/services/providers.js`), nhà cung cấp khai `npm: "@ai-sdk/anthropic"` được xếp `kind: "anthropic"` với base URL `https://api.anthropic.com`. Dự án cố ý **không** dùng lớp tương thích OpenAI cho Anthropic (lớp đó chỉ dành cho thử nghiệm) mà gọi Messages API gốc, vì tool-calls, streaming và ảnh dịch hai chiều sạch hơn ở API gốc.

## Cấu hình

```bash
# .env phía máy chủ — chỉ là tên biến, không điền qua giao diện
ANTHROPIC_API_KEY=sk-ant-...
```

Đặt xong khởi động lại server; nhà cung cấp chỉ xuất hiện khi biến này có giá trị không rỗng. Có thể ghi đè endpoint bằng `PROVIDER_BASE_URL_ANTHROPIC=...`.

## Chuyển đổi hai chiều trong adapter

Đọc trực tiếp trong `providers.js`:

- **Gửi đi** (`buildAnthropicBody`): gom các phần `system` thành một khối system; tin nhắn thường thành block `text`; ảnh `image_url` dạng data URL base64 chuyển thành `{type:"image", source:{type:"base64", media_type, data}}`, ảnh URL https thành `{type:"image", source:{type:"url", url}}`. Công cụ được khai theo định dạng Messages API (`input_schema`).
- **Nhận về**: nối các block text/reasoning thành nội dung; `tool_use` được chuẩn hóa về cùng dạng tool-calls mà vòng lặp agent dùng ở nhóm OpenAI-compatible, và kết quả công cụ được đưa lại thành `tool_result` đúng cặp id.
- Nhờ chuẩn hóa này, cùng một vòng lặp agent (`coding-agent/src/agent/loop.js`) chạy được trên cả hai nhóm mà không cần rẽ nhánh ở tầng trên.

## Lưu ý khi dùng qua coding agent

- Cần model khai trong models.dev có `tool_call: true` để agent gọi công cụ ổn định; model không hỗ trợ tools sẽ bị vòng lặp thử lại không-tools ở vòng đầu (chat thường vẫn chạy).
- Ảnh trong nhiệm vụ coding (công cụ `read` đọc ảnh cho model thị giác) đi qua cùng đường chuyển đổi trên; nếu model đã chọn không có meta vision, server chọn thêm ứng viên thị giác dự phòng (xem [12-chon-model-tu-dong.md](12-chon-model-tu-dong.md)).
- Không có đường OAuth: khóa tĩnh trong `.env` là cơ chế duy nhất cho Anthropic trong dự án hiện tại.

## File mẫu liên quan

`config/examples/providers.anthropic.example.env` trong bộ tài liệu này chỉ minh họa tên biến và cú pháp, không chứa khóa thật.
