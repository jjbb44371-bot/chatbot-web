# 31 — Xử lý lỗi thường gặp

Trang này gom các lỗi người dùng thực tế gặp, nguyên nhân đúng trong code hiện tại, và cách xử lý — không suy đoán ngoài phạm vi dự án. Thông điệp trên giao diện luôn ngắn gọn, không lộ mã HTTP/JSON gốc; chi tiết kỹ thuật nằm ở log server và API.

## Không chat được / báo chưa có key

- Triệu chứng: gửi tin nhận lỗi kiểu 503 hoặc thông báo model không khả dụng.
- Nguyên nhân thường gặp: file `.env` chưa có `NVIDIA_API_KEY` (hoặc các khóa nhà cung cấp khác) — server trả `503 no_api_key` khi chưa cấu hình.
- Xử lý: chép `.env.example` thành `.env`, điền key thật, **khởi động lại** `npm run dev` (dotenv chỉ nạp lúc khởi động), kiểm tra `curl http://127.0.0.1:8080/api/health` thấy `hasServerKey: true`.

## Model biến mất khỏi dropdown hoặc chọn vào bị từ chối

- Nguyên nhân: model đã bị nhà cung cấp gỡ (410), key không được mở cho model đó (404 theo account), hoặc không trả lời được ping — probe loại khỏi danh sách đã kiểm chứng (cache 24h).
- Xử lý: bấm nút làm mới model trên giao diện (gọi `POST /api/models/probe`, cần đăng nhập) hoặc chọn model khác trong danh sách. Đừng tự nhập tên model ngoài danh sách: server từ chối `400 model_not_allowed` ở cả chat lẫn settings, kể cả gọi API trực tiếp.

## Trang Code báo cần đăng nhập / gửi nhiệm vụ bị 401

- Nguyên nhân: chưa đăng nhập (coding agent là tính năng chỉ tài khoản, dùng chung phiên với chatbot).
- Xử lý: đăng nhập ở trang chat chính rồi mở lại `/code.html` trên cùng origin — phiên ở `localStorage` được dùng chung, không truyền token trên URL.

## Agent không sửa file / không chạy được lệnh

- Kiểm tra **profile**: ở `explore`/`plan`, `edit`/`write`/`shell`/`patch`/`execute` bị chặn cứng ở cổng quyền — chuyển sang `build` khi cần sửa.
- Kiểm tra **mode quyền**: ở `ask`, mọi sửa/lệnh đều chờ thẻ duyệt — lượt "treo" thường là đang chờ bạn bấm Duyệt/Từ chối ở thẻ phía trên timeline.
- Lệnh bị từ chối thẳng (deny) kèm lý do: file bí mật, đường dẫn ngoài workspace khi ghi, hoặc lệnh thuộc nhóm hủy diệt hệ thống — đây là chặn cứng, đổi cách làm thay vì tìm đường vòng.

## Doom loop / agent lặp lại một thao tác

- Nguyên nhân: model gọi cùng một cụm công cụ giống hệt 3 lần liên tiếp; vòng lặp dừng và báo rõ để tránh lặp vô hạn.
- Xử lý: mô tả lại nhiệm vụ rõ hơn (mục tiêu cụ thể, file cụ thể, tiêu chí xong), hoặc tách nhiệm vụ thành bước nhỏ hơn rồi gửi lại.

## Tràn ngữ cảnh / trả lời bị cắt giữa chừng

- Phiên dài: agent tự nén khi chạm 70% context và nén mạnh khi nhà cung cấp báo tràn; chủ động hơn thì dùng `/compact` đầu lượt mới hoặc `/clear` cho chủ đề mới (xem tài liệu 22).
- Câu trả lời chatbot bị cắt: trần `max_tokens` là 4096; nếu là model reasoning, deep-thinking cần đăng nhập để được ngân sách lớn hơn.

## Ảnh gửi kèm bị model từ chối

- Cần model thị giác: ở chế độ auto, server tự lọc ứng viên vision khi tin có ảnh; chọn tay model không vision sẽ lỗi — đổi sang model có nhãn thị giác trong danh sách đã kiểm chứng.
- Ảnh 1x1px quá nhỏ có thể bị trả 422 "media could not be screened" — gửi lại ảnh thật kích thước thường.

## MCP không kết nối / công cụ MCP không xuất hiện

- Kiểm tra `/mcp` trên trang Code: trạng thái và era (`modern`/`legacy`) của từng máy chủ; route `GET /api/coding/mcp/status` trả cùng dữ liệu.
- Khai sai transport: thiếu `url` cho http, thiếu `command` cho stdio, hoặc header dạng `env:` trỏ tới biến chưa đặt trong `.env` phía máy chủ.
- Lưu ý versionNegotiation `auto` đã tự lùi từ 2026-07-28 về 2025 khi máy chủ đời cũ không hỗ trợ — lỗi kết nối thật thường nằm ở lệnh khởi động (stdio) sai đường dẫn hoặc URL sai (http).

## Trình duyệt headless báo chưa có nhân nào

- Nguyên nhân: máy chủ chưa cài binary nào trong bốn nhân (chrome/lightpanda/obscura/h5i) và chưa đặt biến env tương ứng.
- Xử lý: cài một nhân hoặc đặt `BROWSER_EXECUTABLE`/`LIGHTPANDA_BIN`/`OBSCURA_BIN`/`H5I_BIN` trong `.env` rồi khởi động lại — xem tài liệu 27. Chọn tay nhân chưa cài sẽ báo lỗi rõ tên nhân đó thay vì tự đổi sang nhân khác.

## Cổng 8080 bị chiếm khi khởi động

- Nguyên nhân: còn tiến trình `node src/server.js` cũ (kể cả sót lại sau khi giết `npm`/dev watcher).
- Xử lý: dừng tiến trình cũ giữ cổng 8080 rồi mới chạy lại `npm run dev`; không chạy `dev` và `start` cùng lúc.

## Kiểm tra cú pháp sau khi sửa code

```bash
npm run check
```

Phải đạt trước khi bàn giao thay đổi; đây là `node --check` trên toàn bộ file server, frontend và coding-agent theo danh sách trong `package.json`.
