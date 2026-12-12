# Dự án mẫu (examples)

Các ví dụ nhỏ chạy được ngay, không cần cài thêm dependency lạ (chỉ dùng Node.js >= 22 thư viện chuẩn, hoặc Python 3 thư viện chuẩn cho `python-tool`):

| Thư mục | Nội dung | Cách chạy nhanh |
|---|---|---|
| `node-api/` | HTTP API thuần Node với routes tách riêng + test bằng `node:test` | `node server.js` rồi `node --test test.mjs` |
| `static-site/` | Trang tĩnh thuần HTML/CSS/JS, mở trực tiếp bằng trình duyệt | Mở `static-site/index.html` |
| `python-tool/` | Công cụ dòng lệnh Python + test `unittest` | `python3 tool.py --help`, `python3 -m unittest test_tool -v` |
| `mcp-echo/` | Máy chủ MCP echo tự viết bằng JSON-RPC qua stdio (không cần SDK) | Xem README trong thư mục |
| `browser-tasks/` | Kịch bản mẫu hướng dẫn agent dùng công cụ `browser_*` | Đọc từng file kịch bản |

Mỗi dự án mẫu có README riêng với các bước chạy và kiểm chứng cụ thể.
