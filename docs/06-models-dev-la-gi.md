# 06 — models.dev là gì và dự án dùng nó ra sao

## models.dev trong một câu

[models.dev](https://models.dev/api.json) là danh mục mở mà dự án lấy về để biết **nhà cung cấp nào có model nào, endpoint ở đâu, model có thị giác/gọi công cụ/context bao nhiêu**. Nó là nguồn danh mục, không phải nơi gọi model.

## Cách tích hợp trong code thật

Toàn bộ nằm trong `coding-agent/src/services/providers.js`:

- `fetchModelsDev()` tải `https://models.dev/api.json`, cache trong bộ nhớ **1 giờ** (`MODELS_DEV_TTL_MS`). Tải lỗi thì dùng cache cũ nếu có.
- Với mỗi nhà cung cấp trong danh mục, `classifyProvider()` chỉ nhận hai nhóm:
  - `kind: "anthropic"` khi khai `npm: "@ai-sdk/anthropic"` → gọi Messages API gốc của Anthropic.
  - `kind: "openai"` khi `npm` là `@ai-sdk/openai-compatible` (hoặc chứa `openrouter`) và có trường `api` (endpoint), cộng thêm các endpoint tương thích cứng trong bảng `HARDCODED_COMPAT` cho OpenAI/Groq/Google/Mistral/xAI/Together/DeepInfra/Cerebras/Perplexity.
- `getConfiguredProviders()` chỉ giữ nhà cung cấp **có khóa trong biến môi trường máy chủ** (tên biến lấy từ trường `env` của models.dev) và gắn metadata từng model qua `providerModels()`: `vision` (input có `image`), `toolCall` (trường `tool_call`), `context` (`limit.context`).
- Model bị loại khỏi danh mục ứng viên nếu: đầu ra không gồm `text`, hoặc id/tên khớp `CHAT_SKIP_RE` (embed, rerank, safety, guard, clip, detector, translate, pii, decider, nemoretriever, cosmos, ising, starcoder, arctic, gliner...). Đây là các model không phải chat thường nên không đưa vào dropdown.
- Nếu models.dev tải không được mà vẫn có `NVIDIA_API_KEY`, dự án rơi xuống cấu hình NVIDIA cứng với `models: null` — ứng viên khi đó lấy từ catalog thẳng của NVIDIA.

## Model id mã hóa `provider/model`

Lựa chọn của người dùng được lưu dạng `"<providerId>/<modelId>"` (`encodeModelId`). Id trần cũ của NVIDIA như `minimaxai/minimax-m3.1-flash` vẫn được nhận và phân giải về nhà cung cấp `nvidia` (`resolveProvider`). Bao giờ cũng chỉ cho chọn model nằm trong danh sách đã kiểm chứng — xem [13-probe-va-danh-sach-da-kiem-chung.md](13-probe-va-danh-sach-da-kiem-chung.md).

## Giới hạn cần nhớ

- models.dev cho biết một model *tồn tại trên giấy*; việc nó gọi được với key của bạn hay không phải do probe quyết định.
- Chỉ nhà cung cấp có key mới xuất hiện. Muốn thêm một nhà cung cấp OpenAI-compatible mới: đặt biến môi trường đúng tên mà models.dev khai, khởi động lại server.
- Trình duyệt không bao giờ thấy khóa hay chi tiết nhà cung cấp; nó chỉ nhận danh sách model đã kiểm chứng.
