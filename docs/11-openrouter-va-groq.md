# 11 — OpenRouter và Groq

## Vị trí trong hệ thống

Cả hai đều thuộc nhóm OpenAI-compatible trong `coding-agent/src/services/providers.js`:

- **Groq** có endpoint cứng: `https://api.groq.com/openai/v1` (bảng `HARDCODED_COMPAT`).
- **OpenRouter** được nhận diện qua điều kiện trong `classifyProvider`: npm chứa `openrouter` và có trường `api` — endpoint lấy từ models.dev. Điều kiện này là điểm khác biệt duy nhất của OpenRouter so với nhà cung cấp compatible thông thường.

## Cấu hình (chỉ phía máy chủ)

```bash
# .env — một trong hai, không cần cả hai
OPENROUTER_API_KEY=sk-or-...
GROQ_API_KEY=gsk_...
```

Khởi động lại server sau khi đặt. Nhà cung cấp không có khóa thì bị bỏ qua hoàn toàn; không có thông báo lỗi nào trên giao diện.

## Điểm mạnh riêng của từng đường

- **Groq** nổi tiếng về tốc độ suy luận; trong dự án, tốc độ này hữu ích nhất cho các lượt probe và cho vòng lặp agent nhiều vòng gọi model (tối đa 20 vòng). Tuy nhiên agent **không** tự đổi nhà cung cấp giữa chừng để nhanh hơn — model được chọn một lần cho phiên (có dự phòng thị giác khi đọc ảnh, xem tài liệu 12).
- **OpenRouter** là cổng tổng hợp nhiều nhà cung cấp phía sau một khóa; id model thường mang dạng có thêm tiền tố nhà cung cấp gốc. Trong dự án, id đầy đủ được mã hóa thành `<providerId>/<modelId>` khi lưu lựa chọn, nên dấu `/` trong model id của OpenRouter vẫn được hiểu đúng (phần sau dấu `/` đầu tiên là model id).

## Probe và chọn tự động

- Model của cả hai phải qua probe như mọi nhà cung cấp khác; catalog lớn không đồng nghĩa gọi được.
- Khi chọn model bằng `"auto"`, ứng viên từ OpenRouter/Groq chỉ được xét trong danh sách đã kiểm chứng, xếp hạng theo quy tắc ở [12-chon-model-tu-dong.md](12-chon-model-tu-dong.md) (ưu tiên MiniMax của NVIDIA, rồi context lớn hơn) — không có ưu tiên đặc biệt cho OpenRouter hay Groq.

## Lưu ý thực tế

- Một số model qua OpenRouter có thể không khai `tool_call` trong models.dev dù phía sau hỗ trợ; agent sẽ rơi xuống đường không-tools ở vòng đầu. Kiểm tra metadata trước khi chọn tay model đó cho việc cần công cụ.
- Giới hạn tốc độ/quota thuộc về phía nhà cung cấp: probe gặp 429 sẽ thử lại một lần sau 5 giây và xếp loại `unknown` chứ không kết luận model chết (xem tài liệu 13).
