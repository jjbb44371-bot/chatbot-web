# 13 — Probe và danh sách model đã kiểm chứng

## Vì sao cần probe

Catalog (NVIDIA hay models.dev) liệt kê cả model đã bị gỡ (HTTP 410), model trả 404 theo từng tài khoản/key, model không trả lời. Người dùng không nên "đánh cược" với một model chết, nên server **tự thử gọi từng ứng viên** trước khi đưa vào dropdown. Toàn bộ logic trong `src/server.js`: `probeOneModel`, `probeModels`, `resolveAllowedModels`.

## Một ứng viên được coi là "sống" khi nào

`probeOneModel()` gửi một tin "ping" ngắn (`maxTokens: 128`, `temperature: 0`, timeout 20s):

- HTTP thành công **và** nội dung (gộp cả `reasoning_content`/`reasoning`) không rỗng → `working`.
- HTTP 404/410/401/403, hoặc 200 nhưng rỗng → `broken` (loại khỏi danh sách).
- **429**: chờ 5 giây thử lại một lần; vẫn lỗi → `unknown`, không kết luận chết.
- Lỗi mạng/timeout: thử lại một lần sau 2 giây; vẫn lỗi → `unknown`.
- "unknown" không bị liệt kê là chết, nhưng cũng chỉ các model `working` mới vào danh sách cho người dùng.

## Cache 24 giờ và làm mới

- Kết quả probe lưu cache trong DB ở khóa setting `model_health`, TTL **24 giờ** (`MODEL_HEALTH_TTL_MS`) để không tốn quota mỗi lần mở trang.
- `GET /api/models` trả danh sách đã kiểm chứng; nút ↻ trên giao diện gọi `POST /api/models/probe` (cần đăng nhập) để kiểm tra lại toàn bộ, trả `{working, total, probedAt}`.
- Chưa có cache thì trả danh sách catalog đã lọc và kiểm tra nền: người dùng thấy model sớm, server vẫn probe ở phía sau. Trong lúc probe đang chạy, các lần gọi lặp lại dùng chung một promise (`probingPromise`) chứ không chạy chồng.

## Ứng viên từ đâu

`candidateModelsForProvider()`: model của nhà cung cấp từ models.dev; riêng NVIDIA được **gộp thêm catalog thẳng** qua `GET {NVIDIA_BASE}/models`, lọc bỏ các loại không phải chat bằng `CHAT_SKIP_RE` (embed/rerank/safety/clip...) — để không mất model đang chạy được mà models.dev chưa liệt kê.

## Cưỡng chế phía server

Danh sách đã kiểm chứng là nguồn sự thật: `modelAllowed()` từ chối mọi tên ngoài danh sách ở cả API chat lẫn settings (`400 model_not_allowed`), kể cả khi gọi API trực tiếp bỏ qua giao diện. Chỉ hai ngoại lệ: `"auto"`/rỗng (được phân giải tự động xuống danh sách đã kiểm chứng) và id trần cũ của NVIDIA phân giải được về nhà cung cấp nvidia.

## Giới hạn cần biết

- Probe chỉ kiểm chứng "gọi ping được", không kiểm chứng độ sâu năng lực (vision/tool-thread thật) — hai năng lực đó dựa trên metadata của models.dev (xem tài liệu 12).
- Model `unknown` do 429/mạng là chuyện tạm thời: bấm làm mới lại sau ít phút thay vì kết luận model đã chết.
