# 08 — Nhóm nhà cung cấp tương thích OpenAI (OpenAI-compatible)

## Đây là nhóm chiếm đa số

Cách phân loại nằm trong `classifyProvider()` (`coding-agent/src/services/providers.js`): một nhà cung cấp trong models.dev được xếp `kind: "openai"` khi khai `npm: "@ai-sdk/openai-compatible"` (hoặc npm chứa `openrouter`) kèm endpoint ở trường `api`, hoặc thuộc bảng endpoint cứng `HARDCODED_COMPAT`. File mẫu `.env.example` ghi rõ: "289 nhà cung cấp tương thích OpenAI trong models.dev cũng dùng chung cơ chế này".

## Một adapter dùng cho tất cả

- Mọi nhà cung cấp nhóm này (**kể cả Anthropic ở tầng chọn model**, nhưng Anthropic dùng Messages API gốc riêng — xem [09-anthropic.md](09-anthropic.md)) đi qua cùng adapter trong `providers.js`: gửi Chat Completions dạng OpenAI (messages, tools, tool_choice, streaming), chuẩn hóa tool-calls khi nhận về.
- Server tự dịch hai chiều nội dung đa phương thức: ảnh `image_url` (data URL base64 hoặc https URL) được giữ nguyên ở nhóm OpenAI-compatible; với Anthropic thì chuyển thành block `image` gốc.
- Nếu model từ chối tham số `tools` (lỗi 400 ở vòng đầu), vòng lặp agent **thử lại không tools** thay vì chết hẳn; lượt trả lời cuối cũng có đường fallback không công cụ.

## Thêm một nhà cung cấp mới (không sửa code)

1. Tìm nhà cung cấp trong [models.dev](https://models.dev/api.json): xem trường `env` (tên biến khóa), `api` (endpoint), `npm`.
2. Đặt đúng biến đó vào `.env` phía máy chủ, ví dụ `DEEPSEEK_API_KEY=sk-...` — **không** đặt qua giao diện, trình duyệt không có ô nhập key.
3. Khởi động lại server. Nhà cung cấp tự xuất hiện trong danh sách cấu hình, model của nó được probe trước khi lên dropdown.
4. Cần endpoint riêng (proxy tự dựng): `PROVIDER_BASE_URL_<ID>=https://...` sẽ ghi đè `api` của models.dev.

Nhiều khóa cho một nhà cung cấp: ngăn cách bằng dấu phẩy/chấm phẩy trong cùng một biến; server xoay vòng (`nextApiKey`).

## Endpoint cứng sẵn có (không phụ thuộc models.dev tải được)

`HARDCODED_COMPAT` trong `providers.js`: `openai` → `https://api.openai.com/v1`, `groq`, `google` (đường `/v1beta/openai`), `mistral`, `xai`, `togetherai`, `deepinfra`, `cerebras`, `perplexity`. Lưu ý: dù endpoint cứng có sẵn, model vẫn phải qua probe mới được liệt kê.

## Giới hạn thật

- Không phải mọi endpoint "tương thích OpenAI" đều hiểu `tools`/streaming giống hệt nhau; khi gặp lỗi, tầng trên tự fallback không-tools ở vòng đầu, nhưng tính năng cần tool-call (coding agent) thực tế cần model khai `tool_call: true` trong models.dev.
- OAuth cho nhà cung cấp/MCP cố ý **chưa triển khai**: chỉ dùng khóa tĩnh qua biến môi trường. Đây là quyết định ghi trong `AGENTS.md` và `mcp-client.js`, không phải thiếu sót tạm thời để "tự chế" thêm ở client.
