# 07 — Nhà cung cấp NVIDIA NIM

## Vai trò trong dự án

NVIDIA là nhà cung cấp mặc định và đường dự phòng: `NVIDIA_API_KEY` trong `.env` là cấu hình tối thiểu để chatbot chạy. Endpoint tích hợp sẵn: `https://integrate.api.nvidia.com/v1` (OpenAI-compatible Chat Completions, streaming qua SSE), hằng số `NVIDIA_BASE` trong `providers.js`.

## Lấy khóa và đặt khóa

1. Tạo key tại build.nvidia.com → API Keys (dạng `nvapi-...`, miễn phí).
2. Ghi vào `.env` cạnh `package.json`: `NVIDIA_API_KEY=nvapi-...` (chép từ `.env.example`, thay giá trị mẫu).
3. Khởi động lại `npm run dev`; log khởi động cho biết trạng thái "ĐÃ CÓ" mà không lộ key.
4. Kiểm tra `curl http://127.0.0.1:8080/api/health` → `hasServerKey: true`.

Một biến có thể chứa nhiều key phân tách bằng dấu phẩy/chấm phẩy; server xoay vòng khi gọi.

## Model mặc định và kiểm chứng thị giác

- Mặc định quen thuộc: **`minimaxai/minimax-m3.1-flash`** (đã kiểm chứng chạy với nhiều loại key; cũng là ứng viên được ưu tiên đầu tiên trong chọn tự động — xem [12-chon-model-tu-dong.md](12-chon-model-tu-dong.md)).
- Model thị giác đã kiểm chứng: `minimaxai/minimax-m3.1-flash`, `nvidia/nemotron-3.5-super-vl-120b-a12b`, `thinkingmachines/inkling-2-small`.
- Ảnh gửi dạng `image_url` sau khi trình duyệt thu nhỏ tối đa 1568px; ảnh 1x1px quá nhỏ có thể bị model từ chối 422.

## Đặc thù phải biết

- NVIDIA **thường xuyên gỡ model** (model cũ trả HTTP 410) và **một số model trả 404 theo từng tài khoản/key** dù có trong catalog công khai. Vì vậy danh sách cho người dùng không lấy thẳng catalog: server probe từng ứng viên bằng tin "ping" ngắn, chỉ giữ model trả lời được, cache 24h (xem tài liệu 13).
- Với nhà cung cấp `nvidia`, `candidateModelsForProvider` trong `src/server.js` **gộp thêm catalog thẳng của NVIDIA** (`GET /v1/models`, lọc bằng `CHAT_SKIP_RE`) để không mất model đang chạy được mà models.dev chưa liệt kê.
- Người dùng không tự nhập tên model: tên ngoài danh sách đã kiểm chứng bị server từ chối `400 model_not_allowed` ở cả API chat lẫn settings, kể cả gọi API trực tiếp.
- Gốc ghi đè endpoint (ít dùng): `PROVIDER_BASE_URL_NVIDIA=...` trong `.env`.

## Khi NVIDIA lỗi

- 503 `no_api_key`: chưa có key hợp lệ trong `.env`.
- Model biến mất khỏi dropdown sau probe: khả năng cao đã bị gỡ (410) hoặc key không được mở cho model đó (404 theo account) — đổi model khác trong danh sách thay vì đoán nguyên nhân, rồi bấm làm mới/probe lại.
