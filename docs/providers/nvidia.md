# NVIDIA (`nvidia`)

## Tóm tắt

| Mục | Giá trị trong dự án này |
|---|---|
| Mã nhà cung cấp (`providerId`) | `nvidia` |
| Loại giao thức | OpenAI-compatible (Chat Completions) |
| Endpoint gốc | `https://integrate.api.nvidia.com/v1` |
| Mã model chọn trong giao diện/API | `nvidia/<modelId>` |
| Biến ghi đè endpoint | `PROVIDER_BASE_URL_NVIDIA` |

Đây là tuyến mặc định và dự phòng của dự án: adapter gửi `POST {base}/chat/completions` với `Authorization: Bearer <khóa>`, cả stream lẫn không stream. Nếu tải models.dev thất bại hoặc không có nhà cung cấp nào cấu hình được, server dùng NVIDIA với danh mục lấy thẳng từ `GET /v1/models`; khi models.dev tải được, danh mục NVIDIA còn được gộp thêm các id lấy thẳng từ endpoint này để không mất model đang chạy được mà catalog chưa liệt kê (các id gộp thêm này có metadata mặc định `vision=false`, `toolCall=false`).

## Biến môi trường cần đặt

Đặt trong `.env` ở gốc `chatbot-web/` (file này đã gitignore, không commit), rồi khởi động lại server (`npm run dev`). Khóa chỉ nằm phía máy chủ, trình duyệt không bao giờ nhìn thấy.

```dotenv
NVIDIA_API_KEY=nvapi-...khóa-thật-điền-vào-dotenv...
```

- Một biến có thể chứa nhiều khóa ngăn cách bằng dấu phẩy hoặc chấm phẩy; server xoay vòng khóa khi gọi (`nextApiKey`) — hữu ích khi một khóa chạm giới hạn tần suất.
- Đổi endpoint mà không đổi khóa bằng biến `override` ở bảng trên. Biến ghi đè này chỉ thay địa chỉ của nhà cung cấp đã được nhận diện, không tự tạo nhà cung cấp hoàn toàn mới ngoài catalog/hardcode.
- Nhà cung cấp không có khóa đặt sẽ bị bỏ qua hoàn toàn, không báo lỗi cho người dùng cuối.

## Ghi chú cấu hình

- Lấy khóa tại trang quản trị NVIDIA NIM/build.nvidia.com rồi điền vào `NVIDIA_API_KEY`.
- Không đặt khóa vào bất kỳ ô nào ở giao diện trình duyệt; trang web chỉ gửi tên model đã chọn, máy chủ tự gắn khóa.
## Lưu ý riêng

- Id trần kiểu cũ (ví dụ `minimaxai/minimax-m3.1-flash`) vẫn được nhận và phân giải về NVIDIA, tương thích các lựa chọn đã lưu trước khi có mã hoá `provider/model`.
- NVIDIA thường rút model (HTTP 410) và nhiều model trả 404 theo từng tài khoản/khóa dù có trong danh mục công khai — đưa vào danh sách chỉ nhờ probe, không nhờ có trong catalog.
- Model mặc định được ưu tiên khi chọn tự động là `nvidia/minimaxai/minimax-m3.1-flash`; muốn mặc định khác phải sửa mức ưu tiên trong `selectAutoModel`, đừng chỉ đổi ghi chú.
- Một số model suy luận trả `reasoning_content`/`reasoning`: probe vẫn tính là chạy được nếu phần reasoning có chữ.

## Cách model được liệt kê (probe)

1. Khi cần danh sách, server tải danh mục từ `https://models.dev/api.json` (cache bộ nhớ 1 giờ) rồi chỉ giữ nhà cung cấp có ít nhất một biến môi trường khóa đã đặt, đúng biến khai trong catalog của nhà cung cấp đó.
2. Mỗi model trong catalog được lọc ở bước dựng ứng viên: bỏ qua model không có `id`, model mà `modalities.output` có khai báo nhưng không gồm `text`, và model/context khớp `CHAT_SKIP_RE` (embed, rerank, safety, guard, clip, detector, translate, pii, nemoretriever, starcoder, gliner...). Metadata còn lại gồm `vision` (đầu vào có `image`), `toolCall` (`tool_call === true`) và `context` (`limit.context`).
3. Ứng viên được "probe": server gửi một completion ngắn `ping` (`maxTokens` 128, `temperature` 0, timeout 20 giây, tối đa 2 worker song song). Có nội dung hoặc reasoning không rỗng thì coi là chạy được; 404/410/401/403 hoặc trả rỗng thì loại; 429 thì chờ 5 giây thử lại, lỗi mạng/timeout thử lại sau 2 giây và xếp `unknown` — model đã từng chạy được vẫn được giữ khi `unknown`, tránh loại oan cả ngày.
4. Kết quả được cache trong DB 24 giờ (khóa `model_health`). Bấm nút làm mới ở giao diện gọi `POST /api/models/probe` để kiểm tra lại ngay (đăng nhập mới được gọi). Model ngoài danh sách đã kiểm chứng bị máy chủ từ chối (`400 model_not_allowed`) ở cả chat và settings, kể cả khi gọi API trực tiếp — người dùng không tự nhập tên model.

## Model được chọn tự động (auto) thế nào

Khi người dùng chọn `auto`, `selectAutoModel` chỉ xét các model đã probe chạy được và có metadata từ catalog: cần thị giác (`needsVision`) thì giữ các ứng viên `vision=true` nếu có ít nhất một ứng viên như vậy; cần gọi công cụ (`needsTools`) thì áp thêm lọc `toolCall=true` sau lọc thị giác, cũng chỉ khi tồn tại ứng viên khớp. Sau đó ứng viên mặc định `nvidia/minimaxai/minimax-m3.1-flash` được đưa lên đầu nếu có mặt, kế đến context lớn hơn thắng, cuối cùng giữ thứ tự ổn định của danh sách đã phép. Nếu metadata thiếu, model coi như không vision, không toolCall, context 0 — nên model chỉ có trong danh mục riêng của NVIDIA (không có trên models.dev) thường ít được auto chọn cho việc cần ảnh/công cụ.

## Kiểm tra nhanh sau khi cấu hình

1. Đặt khóa, khởi động lại server, rồi mở trang chat/code và bấm nút làm mới danh sách model (hoặc đăng nhập rồi gọi `POST /api/models/probe`).
2. Chỉ những model probe trả lời được mới có thể chọn; nếu nhà cung cấp không có model nào trong danh sách, khả năng cao khóa sai/sai biến, tài khoản chưa được cấp model, hoặc endpoint ghi đè sai.
3. Đọc log máy chủ để phân biệt 401/403 (khóa/quyền), 404/410 (model đã rút hoặc không thuộc tài khoản), 429 (quota/tần suất) — đừng đưa các chi tiết này lên giao diện người dùng.
