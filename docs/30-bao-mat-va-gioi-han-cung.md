# 30 — Bảo mật và các giới hạn cứng (hard limits)

## Nguyên tắc phân tầng

Bảo vệ của dự án gồm ba lớp chồng nhau, thứ tự ưu tiên giảm dần: **(1) guardrail gốc phía máy chủ** (không bao giờ xuống trình duyệt), **(2) cổng quyền ba chế độ** của coding agent, **(3) chặn cứng** không chế độ nào phá được. Chi tiết từng lớp nằm rải trong các tài liệu 02, 16, 18, 25, 27; tài liệu này gom lại thành một mặt bằng duy nhất để đối chiếu khi thiết kế tính năng mới.

## Những giới hạn không thương lượng

- **Khóa API chỉ ở máy chủ.** `.env` phía server (dotenv), trình duyệt không chứa key và không có ô nhập key; server tuyệt đối không nhận key từ trình duyệt gửi lên. Log khởi động chỉ báo "ĐÃ CÓ" hay chưa.
- **System prompt không lộ.** Browser chỉ gửi khóa phong cách (`friendly`/`professional`/`direct`/`custom`); server tự phân giải prompt gốc. Hướng dẫn tùy chỉnh của người dùng bị giới hạn 1.000 ký tự, lọc nội dung, và luôn dưới quyền guardrail gốc — người dùng không sửa được prompt gốc.
- **Không ghi ngoài workspace.** Chuẩn hóa realpath, chặn `../` và symlink thoát jail ở mọi công cụ file và shell.
- **Không đọc/ghi bí mật.** `.env*` (trừ `.env.example`), `id_rsa`, `id_ed25519`, `credentials.json`, thư mục `secret(s)` bị chặn ở cổng quyền. Đọc ngoài workspace thì phải qua thẻ duyệt (trừ mode accept), ghi ngoài workspace bị deny thẳng.
- **Lệnh hủy diệt hệ thống bị chặn cứng:** `rm -rf` vào gốc/thư mục hệ thống, `sudo`/`su`, `chmod 777`, `curl|sh`, `dd of=`, `mkfs`/shutdown/reboot, ghi thẳng thư mục hệ thống, fork bomb.
- **Cách ly theo tài khoản:** phiên, cài đặt, lịch hẹn, job nền đều lọc theo `user_id`; mật khẩu băm scrypt, xác thực bearer token; quy tắc username/password kiểm tra cả phía server nên gọi API trực tiếp không bỏ qua được.

## Chống SSRF và dữ liệu ngoài

- `web_fetch` và trình duyệt headless chặn địa chỉ riêng/nội bộ, kể cả sau redirect; `web_fetch` giới hạn 2MB, timeout 25s.
- File đính kèm: tối đa 5 file, 10MB/file ở chatbot; server lưu bản gốc ở `data/uploads/` (UUID), thư mục `data/` không phục vụ tĩnh qua HTTP, xóa phiên xóa luôn file.
- MCP: header bí mật tham chiếu bằng `env:TEN_BIEN`, file `mcp.json` không chứa khóa thật; SDK MCP ghim `^2.3.0` vì các bản 2.0.0–2.2.0 rò rỉ header/body qua redirect chéo origin (đã vá trong bản ghim).

## Giới hạn vận hành kèm theo

- `max_tokens` trả lời chatbot là 4096 (1024 bị reasoning model tiêu hết vào thinking và cắt câu giữa chừng).
- Mọi model ngoài danh sách đã probe đều bị từ chối `model_not_allowed` ở API chat và settings.
- `npm run check` là chốt kiểm tra cú pháp bắt buộc trước khi coi thay đổi là xong; server mặc định chạy `npm run dev`, chỉ `npm run start` khi chủ dự án nói rõ.

## Khi nghi ngờ một tính năng mới vi phạm

Đặt ba câu hỏi theo thứ tự: (1) Nó có cần lộ system prompt hay khóa không — nếu có thì dừng; (2) Nó có mở đường ghi/đọc ra ngoài các ranh giới trên không — nếu có thì phải qua thẻ duyệt hoặc bị chặn cứng; (3) Nó có tạo bề mặt tấn công mới (URL tùy ý, lệnh tùy ý, file tùy ý) mà chưa qua cổng quyền không — nếu có thì đưa vào cổng quyền trước khi quảng cáo công cụ đó cho model.
