# 10 — Google Gemini qua đường tương thích OpenAI

## Đường gọi thật trong dự án

Google nằm trong bảng endpoint cứng `HARDCODED_COMPAT` của `coding-agent/src/services/providers.js`:

```
google → https://generativelanguage.googleapis.com/v1beta/openai
```

Tức Gemini được gọi qua **đường OpenAI-compatible của Google** (Chat Completions), dùng chung adapter với OpenAI/Groq... — không có adapter Gemini riêng trong code. Nếu models.dev khai nhà cung cấp Google với endpoint khác, endpoint trong danh mục (trường `api`) vẫn được tôn trọng theo `classifyProvider`.

## Cấu hình

```bash
# .env phía máy chủ
GOOGLE_API_KEY=AIza...
```

(Tên biến đúng như dòng mẫu trong `.env.example`: `# GOOGLE_API_KEY=AIza...`.) Đặt xong khởi động lại server; chỉ khi biến có giá trị thì nhà cung cấp mới được liệt kê và model mới được probe.

## Điều kiện để model xuất hiện trong dropdown

1. Model phải có trong models.dev của nhà cung cấp Google, đầu ra gồm `text`, không dính `CHAT_SKIP_RE`.
2. Metadata `vision`/`toolCall`/`context` từ models.dev quyết định việc chọn tự động (ảnh cần vision, agent cần toolCall).
3. Probe phải thành công (HTTP 2xx và có nội dung/reasoning) với chính key của máy chủ — model có trong catalog nhưng key chưa được mở vẫn bị loại.

## Ảnh và công cụ

- Ảnh gửi dạng part `image_url` như mọi nhà cung cấp OpenAI-compatible khác; model Gemini cần có meta `vision` trong danh mục thì mới được chọn tự động khi nhiệm vụ có ảnh.
- Với coding agent, cần model khai `tool_call: true`; thiếu thì vòng lặp thử lại không-tools ở vòng đầu và agent thực tế sẽ không gọi được công cụ.

## Giới hạn

- Dự án không triển khai đường Gemini gốc (generateContent) hay OAuth phía Google; mọi thứ qua khóa tĩnh `GOOGLE_API_KEY` và adapter OpenAI-compatible. Đây là quyết định thiết kế ghi trong `providers.js`, không phải thiếu sót cần tự chế thêm endpoint.
- Tên model Gemini trong dropdown là id do models.dev/nhà cung cấp khai (mã hóa dạng `google/<modelId>` khi lưu lựa chọn). Khi Google đổi tên model, chạy lại probe (nút làm mới model / `POST /api/models/probe` cần đăng nhập).
