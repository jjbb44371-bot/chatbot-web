# Ví dụ mcp-echo

Máy chủ MCP (Model Context Protocol) echo tối thiểu **tự viết bằng JSON-RPC 2.0 qua stdio** — không cần cài SDK máy chủ nào. Mục đích: một ví dụ máy chủ MCP chạy ngay để thử kết nối từ coding agent của dự án chính.

Nếu máy bạn đã có sẵn gói `@modelcontextprotocol/sdk` (bản máy chủ) thì có thể viết lại bằng SDK; bản tự viết ở đây giữ mọi trường hợp chạy được mà không thêm phụ thuộc.

## File trong thư mục

- `server.mjs` — máy chủ stdio: xử lý `initialize`, `ping`, `tools/list`, `tools/call` cho hai công cụ `echo` và `reverse`. Mọi thông điệp là một dòng JSON trên stdout; log (nếu có) chỉ ghi stderr.
- `test-server.mjs` — kiểm thử tự động: khởi động `server.mjs` như tiến trình con và gửi thông điệp JSON-RPC qua stdin/stdout.

## Chạy kiểm thử độc lập

```bash
cd examples/mcp-echo
node test-server.mjs
```

Mong đợi 4 dòng PASS: initialize trả serverInfo, tools/list có echo+reverse, echo lặp lại văn bản, reverse đảo ngược chuỗi.

## Kết nối từ coding agent của dự án chính

Thêm mục server sau vào `coding-agent/mcp.json` (đường dẫn tính từ gốc `chatbot-web/`):

```json
{
  "servers": [
    {
      "name": "echo",
      "command": "node",
      "args": ["examples/mcp-echo/server.mjs"]
    }
  ]
}
```

Rồi khởi động lại `npm run dev` ở gốc dự án, mở `/code.html`, gõ `/mcp` để xem trạng thái kết nối, và nhờ agent dùng công cụ `echo_echo` (tên chuẩn hóa `<server>_<tool>`). Ở mode `ask`/`auto`, công cụ này sẽ hiện thẻ duyệt như mọi công cụ khác trừ khi đánh dấu `trusted` — xem tài liệu `docs/25-mcp-stdio-va-http.md`.

## Giới hạn cố ý

Ví dụ chỉ gồm hai công cụ tính thuần văn bản, không tài nguyên/prompts của MCP, không xác thực. Đừng dùng mẫu này cho máy chủ thật có dữ liệu nhạy cảm.
