# 12 — Chọn model tự động (auto routing)

## Khi nào auto được dùng

Khi người dùng chọn `"auto"` (hoặc để trống) ở chatbot hay trang Code, server **không** bắt người dùng chọn tay một id cụ thể. `resolveModelForRequest()` trong `src/server.js` gọi `providersSvc.selectAutoModel({providers, allowed, needsVision, needsTools})` trong `coding-agent/src/services/providers.js` — hợp đồng kỳ vọng đúng như tên các tham số.

## Thuật toán xếp hạng (đọc từ `selectAutoModel`)

1. **Dựng ứng viên** từ danh sách `allowed` (chỉ các model đã probe chạy được). Id mã hóa `<provider>/<model>` được tách tại dấu `/` đầu tiên; id trần cũ của NVIDIA được gán về nhà cung cấp `nvidia`. Không phân giải được nhà cung cấp nào thì bỏ qua ứng viên đó.
2. **Lọc theo nhu cầu:**
   - Cần ảnh (`needsVision`, ví dụ tin chat có ảnh đính kèm): chỉ giữ ứng viên có meta `vision` — **nhưng chỉ khi tồn tại ít nhất một ứng viên vision**; không có thì giữ nguyên toàn bộ pool thay vì trả rỗng.
   - Cần công cụ (`needsTools`, luôn bật ở `/api/coding/chat/stream`): sau lọc vision, chỉ giữ ứng viên `toolCall` tương tự, với cùng quy tắc "chỉ lọc khi có ít nhất một ứng viên đạt".
3. **Xếp hạng:** ứng viên mặc định `nvidia/minimaxai/minimax-m3.1-flash` lên đầu; sau đó **context lớn hơn thắng** (`limit.context` từ models.dev); cuối cùng giữ thứ tự ổn định theo danh sách `allowed`.
4. Không có ứng viên phân giải được → trả `null`, và tầng trên trả `503 no_api_key`.

## Hai lần chọn trong một lượt coding

- **Chọn chính:** với `/api/coding/chat/stream`, `resolveModelForRequest(requested, {needsVision:false, needsTools:true})`.
- **Dự phòng thị giác:** nếu model chính không có meta vision, server chọn thêm một ứng viên `{needsVision:true, needsTools:true}` làm `visionFallback`. Khi công cụ `read` đọc ảnh mà model hiện tại không xem được, vòng lặp chuyển sang model thị giác dự phòng này thay vì bó tay.

## Metadata quyết định mọi thứ

`vision`, `toolCall`, `context` lấy từ `provider.models` theo model id (từ models.dev, xem tài liệu 06). Không có meta thì coi như: không vision, không toolCall, context = 0. Nghĩa là model mới qua catalog NVIDIA-append (không có trong models.dev) sẽ có context 0 khi xếp hạng auto — vẫn chọn được nếu thuộc danh sách đã kiểm chứng, nhưng thua các ứng viên có context lớn.

## Người dùng vẫn chọn tay được

Chọn một model cụ thể trong dropdown luôn thắng auto: `resolveModelForRequest` với id không phải `"auto"` đi đường `resolveProvider` trực tiếp, chỉ bị chặn nếu id ngoài danh sách đã kiểm chứng (`400 model_not_allowed`).
