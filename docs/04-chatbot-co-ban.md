# 04 — Chatbot cơ bản: một đường duy nhất qua máy chủ

## Luồng bắt buộc (không phá vỡ)

```
Trình duyệt → POST /api/chat/stream → server.js → NVIDIA (hoặc nhà cung cấp đã cấu hình) → SSE streaming về trình duyệt
```

- Trình duyệt **không bao giờ** gọi thẳng NVIDIA, không chứa API key, không có chế độ "demo" chạy local. Endpoint proxy cũ `/v1/chat/completions` đã bị loại bỏ.
- Server lấy key từ `.env` (dotenv), lấy lịch sử trong SQLite khi đã đăng nhập, stream câu trả lời về dạng SSE, đồng thời lưu cả tin của người dùng và câu trả lời vào DB.
- Khách không đăng nhập: ngữ cảnh lấy từ `history` do trình duyệt gửi kèm, không lưu phía server.

## Các chế độ kèm theo (chỉ tài khoản)

- **Tìm kiếm web (agent loop, tối đa 3 vòng công cụ):** khi bật `webSearch`, server cấp cho model hai công cụ `web_search` và `web_fetch`; model tự quyết định gọi, server thực thi rồi đưa kết quả quay lại. Nguồn tìm kiếm xếp lớp dự phòng: Tavily (keyless không cần `TAVILY_API_KEY`, Bearer khi có key) → DuckDuckGo Lite → Wikipedia. `web_fetch` đọc một URL với chặn SSRF (địa chỉ riêng/nội bộ bị chặn, kể cả sau redirect), giới hạn 2MB, timeout 25s. Model nào từ chối tham số `tools` sẽ quay về streaming thường.
- **Deep-thinking:** chỉ tài khoản; server bỏ qua yêu cầu của guest, còn tài khoản thật được ngân sách token lớn hơn, thêm chỉ dẫn suy luận sâu sau lớp guardrail, và phần suy luận được stream về dạng thu gọn phía trên câu trả lời.

## Đính kèm

- Nút **+** (hoặc dán Ctrl+V, kéo-thả): tối đa 5 file, mỗi file tối đa 10MB.
- Ảnh: trình duyệt thu nhỏ xuống tối đa 1568px, gửi dạng `image_url`; cần model thị giác (đã kiểm chứng chạy: `minimaxai/minimax-m3.1-flash`, `nvidia/nemotron-3.5-super-vl-120b-a12b`, `thinkingmachines/inkling-2-small`).
- Tài liệu text (.txt/.md/.csv/.json/code...): chữ được đọc ở trình duyệt, tối đa 60.000 ký tự/file, đưa vào ngữ cảnh.
- PDF: file gốc tải lên server, server trích lớp chữ (pdfjs-dist nạp lười, dự phòng bộ trích xuất tự viết) rồi đưa vào ngữ cảnh; PDF dạng ảnh quét không có lớp chữ sẽ được báo rõ thay vì bịa nội dung.
- Tài khoản thật: file gốc lưu ở `data/uploads/` đặt tên UUID, metadata ở bảng `attachments`; xóa đoạn chat cũng xóa file trên đĩa.

## Phong cách trả lời và lỗi hiển thị

- Trình duyệt chỉ gửi **khóa phong cách** (`friendly`/`professional`/`direct`/`custom`); server tự phân giải system prompt thật và nhiệt độ. System prompt không bao giờ xuống trình duyệt hay nằm trong API response.
- Lỗi trên giao diện ngắn gọn thân thiện, không lộ mã HTTP hay JSON gốc; mỗi bong bóng lỗi có nút "Thử lại" gửi lại đúng tin và đính kèm vừa lỗi. Dưới ô nhập chỉ có đúng một dòng: "Trí tuệ nhân tạo có thể sai, vui lòng kiểm tra lại."
