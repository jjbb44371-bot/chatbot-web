# 25 — Máy chủ MCP: stdio và Streamable HTTP

## MCP trong dự án này

Coding agent kết nối tới các máy chủ MCP (Model Context Protocol) bằng SDK chính thức `@modelcontextprotocol/client` bản v2 (ghim `^2.3.0` vì 2.0.0–2.2.0 rò rỉ header/body qua redirect chéo origin). Vòng lặp agent, cổng quyền và điều phối công cụ vẫn tự viết; SDK chỉ dùng riêng cho client MCP trong `coding-agent/src/services/mcp-client.js`, nạp **lười** ở lần kết nối đầu tiên.

## Khai báo trong `coding-agent/mcp.json`

```json
{ "servers": [] }
```

Mỗi mục server gồm `name` bắt buộc và một trong hai đường vận chuyển:

**stdio (mặc định)** — chạy một tiến trình con và nói chuyện qua stdin/stdout:

```json
{ "name": "echo", "command": "node", "args": ["examples/mcp-echo/server.mjs"], "env": {} }
```

**http (Streamable HTTP)** — kết nối tới URL của máy chủ MCP:

```json
{
  "name": "remote",
  "transport": "http",
  "url": "https://example.com/mcp",
  "headers": { "Authorization": "env:MCP_TOKEN" }
}
```

Trường `transport` thiếu thì suy ra từ việc có `url` hay không. `command`/`args`/`env` chỉ dùng cho stdio; `url`/`headers` chỉ cho http.

## Bí mật không nằm trong file cấu hình

Giá trị header dạng `env:TEN_BIEN` được lấy từ biến môi trường phía máy chủ lúc kết nối (`resolveHeaders`), nên `mcp.json` không bao giờ chứa khóa thật. File mẫu ở `config/examples/mcp.stdio.example.json` và `mcp.http.example.json` minh họa đúng cú pháp này. OAuth cho máy chủ MCP cố ý **chưa triển khai**: khi cần sẽ khai khối `oauth` gồm `issuer`, `clientId`/`clientSecret` dạng `env:...`, `scopes` — hiện tại đừng tự chế luồng OAuth ở client.

## Đàm phán phiên bản giao thức

Mặc định `auto`: thử bản mới 2026-07-28 trước, lùi về bản 2025 khi máy chủ không hỗ trợ (probe chờ tối đa 10s). Từng máy chủ có thể ép cứng bằng `"versionNegotiation": "pin:2026-07-28"` (hoặc dạng object `{"pin": "..."}`), hoặc `"legacy"` để bỏ qua bước dò với máy chủ đời cũ đã biết. Lệnh `/mcp` trên trang Code hiển thị trạng thái và era `modern`/`legacy` của từng kết nối; route `GET /api/coding/mcp/status` trả cùng dữ liệu cho công cụ ngoài.

## Công cụ MCP xuất hiện thế nào trong agent

- Tên công cụ được chuẩn hóa thành `<server>_<tool>` (ký tự lạ thành `_`, tối đa 80 ký tự) và quảng cáo cùng danh sách công cụ của agent.
- Chúng **qua cổng quyền như mọi công cụ khác**: server đánh dấu `trusted` thì chạy luôn ở mode `ask`/`auto`; không trusted thì hỏi duyệt như thường. Đừng đặt `trusted` cho server chưa rõ nguồn gốc.
- Kết nối mở lười và tái sử dụng trong tiến trình; timeout kết nối 60s. Sửa `mcp.json` được nạp lại theo mtime của file khi có kết nối mới.
- MCP lo phần giao thức phiên bản: khi máy chủ MCP không hỗ trợ `2026-07-28` mà chỉ hỗ trợ 2025, chế độ `auto` tự lùi về 2025 thay vì báo kết nối thất bại.

## Chạy thử nhanh

Ví dụ tối thiểu tự viết (không cần cài SDK server) ở `examples/mcp-echo/` — chép mục server của nó vào `coding-agent/mcp.json`, mở trang Code, gõ `/mcp` để xem trạng thái kết nối và era, rồi nhờ agent dùng công cụ echo.
