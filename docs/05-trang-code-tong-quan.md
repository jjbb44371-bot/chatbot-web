# 05 — Trang Code (/code.html) tổng quan

## Trang này là gì

`/code.html` (frontend tĩnh trong `public/code.html` + `public/code.js`) là giao diện của **coding agent tự viết bằng Node.js** nằm trong thư mục `coding-agent/`. Nó chạy **trong cùng tiến trình** với chatbot ở cổng 8080: server chính nạp lõi coding-agent và gắn các route `/api/coding/*`. Không có `package.json`/server/port riêng cho coding-agent — đừng tạo.

Vào trang bằng mục **Code** trong phần cài đặt của chatbot; dùng chung đăng nhập vì cùng origin. Workspace mẫu để thử: `coding-agent/workspace/sample-app/` (có sẵn test sai cố ý để luyện agent).

## Bố cục chính (đọc từ `public/code.html`)

- Ô nhập nhiệm vụ, chọn **workspace**, chọn **profile** (`build` / `plan` / `explore`), chọn **chế độ quyền** (`ask` / `auto` / `accept`), chọn model (kèm ô tìm model).
- Gõ `/` để mở bảng lệnh: lệnh dựng sẵn (`/new`, `/clear`, `/compact`, `/goal`, `/schedule`, `/undo`, `/redo`, `/btw`, `/mcp`, `/export`, `/profile`, `/mode`, `/model`...) và lệnh tùy chỉnh từ file `.md` (xem [24-lenh-tuy-chinh.md](24-lenh-tuy-chinh.md)).
- Gõ `!` ở đầu ô nhập để chạy shell trực tiếp qua cổng quyền; gõ `@` để gắn file vào nhiệm vụ, kèm được khoảng dòng dạng `#dòng-đầu-cuối`.
- Timeline hiển thị xen kẽ tin nhắn, bước công cụ, thẻ duyệt (diff trước khi sửa, nút Duyệt/Từ chối), câu hỏi của agent, và thông điệp trung gian trong lúc làm việc.

## Route API chính (trong `src/server.js`, đều cần đăng nhập trừ khi nêu khác)

| Route | Việc |
|---|---|
| `GET /api/coding/me` | Thông tin tài khoản hiện tại |
| `GET /api/coding/models` | Danh sách model đã kiểm chứng (dạng `{data:[{id, object:"model"}]}`) |
| `POST /api/coding/chat/stream` | Gửi nhiệm vụ, stream SSE toàn bộ lượt agent |
| `GET /api/coding/sessions` · `GET/PATCH/DELETE /api/coding/sessions/<id>` | Liệt kê/mở/đổi tên/xóa phiên làm việc |
| `POST /api/coding/sessions/<id>/clear` · `/compact` · `/goal` · `/undo` · `/redo` · `/fork` | Thao tác ngữ cảnh và mục tiêu của phiên |
| `GET /api/coding/files?workspace=...` | Liệt kê file trong workspace (để gắn bằng `@`, tối đa 500 file, sâu 6 cấp) |
| `GET /api/coding/commands?workspace=...` | Khám phá lệnh tùy chỉnh |
| `GET /api/coding/read-file?workspace=&path=&offset=&limit=` | Đọc file đã gắn |
| `POST /api/coding/commands/shell` | Chạy khối shell của lệnh tùy chỉnh / lệnh `!` trực tiếp, qua cổng duyệt |
| `POST /api/coding/approvals/<id>` | Gửi quyết định duyệt/từ chối |
| `POST /api/coding/btw` | Hỏi nhanh dựa trên ngữ cảnh phiên, không lưu lịch sử |
| `GET/POST /api/coding/schedules`, `.../<id>/pause|resume|delete` | Lịch hẹn nhắc việc |
| `GET /api/coding/mcp/status` | Trạng thái kết nối MCP |
| `GET /api/coding/memory`, `GET /api/coding/search?q=` | Bộ nhớ bền vững và tìm phiên theo nội dung (FTS5) |

## Cách bắt đầu an toàn

1. Chọn profile **explore**, mode **ask**, workspace mẫu; gửi nhiệm vụ đọc-only.
2. Chỉ chuyển sang **build** khi cần sửa file, và đọc kỹ diff trên thẻ duyệt trước khi bấm Duyệt.
3. Chi tiết từng nhóm chức năng nằm ở các tài liệu 14–22 và 23–31 trong bộ này.
