# Together (togetherai) (`togetherai`)

## Tóm tắt

| Mục | Giá trị trong dự án này |
|---|---|
| Mã nhà cung cấp (`providerId`) | `togetherai` |
| Loại giao thức | OpenAI-compatible (Chat Completions) |
| Endpoint gốc | `https://api.together.xyz/v1` |
| Mã model chọn trong giao diện/API | `togetherai/<modelId>` |
| Biến ghi đè endpoint | `PROVIDER_BASE_URL_TOGETHERAI` |

Tên file này là `together.md` cho gọn, nhưng mã nhà cung cấp đúng trong code và catalog là `togetherai` (khóa trong `HARDCODED_COMPAT`). Hệ quả quan trọng: model được mã hoá dạng `togetherai/<modelId>` và biến ghi đè là `PROVIDER_BASE_URL_TOGETHERAI`, không phải `..._TOGETHER`. Id model của Together thường chứa thêm dấu gạch chéo của tổ chức, việc phân giải chỉ cắt ở dấu gạch chéo đầu tiên nên vẫn đúng.

## Biến môi trường cần đặt

Đặt trong `.env` ở gốc `chatbot-web/` (file này đã gitignore, không commit), rồi khởi động lại server (`npm run dev`). Khóa chỉ nằm phía máy chủ, trình duyệt không bao giờ nhìn thấy.

```dotenv
TOGETHER_API_KEY=...khóa-thật-điền-vào-dotenv...
```

- Một biến có thể chứa nhiều khóa ngăn cách bằng dấu phẩy hoặc chấm phẩy; server xoay vòng khóa khi gọi (`nextApiKey`) — hữu ích khi một khóa chạm giới hạn tần suất.
- Đổi endpoint mà không đổi khóa bằng biến `override` ở bảng trên. Biến ghi đè này chỉ thay địa chỉ của nhà cung cấp đã được nhận diện, không tự tạo nhà cung cấp hoàn toàn mới ngoài catalog/hardcode.
- Nhà cung cấp không có khóa đặt sẽ bị bỏ qua hoàn toàn, không báo lỗi cho người dùng cuối.

## Ghi chú cấu hình

- Tạo khóa Together tại together.ai, điền `TOGETHER_API_KEY`, khởi động lại server.
- Nhớ mã hoá `togetherai/...` khi gọi API trực tiếp hoặc cấu hình mặc định.
## Lưu ý riêng

- Chợ model mở của Together có nhiều model cộng đồng với chất lượng/tool-call rất khác nhau: đừng tin tên model, hãy tin kết quả probe và metadata `tool_call` trên catalog.
- Nhiều model open-weight trên Together không hỗ trợ gọi công cụ theo chuẩn; khi coding agent cần tool, chọn đúng model khai `toolCall=true`, nếu không vòng lặp công cụ sẽ nhận phản hồi không có tool call.
- Một số model cần tham số suy luận riêng; adapter chỉ gửi trường chuẩn nên các model đó có thể trả lời lệch kỳ vọng hoặc báo lỗi tham số — khi đó loại model khỏi lựa chọn thực tế bằng cách không để nó lọt qua probe ở môi trường của bạn.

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
