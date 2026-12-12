# 18 — Shell và PTY thật

## Công cụ shell của agent

`shell` chạy lệnh trong workspace đã chọn (cwd luôn trong workspace), với các tham số `workdir` (thư mục con trong workspace), `timeout` (mặc định theo cấu hình, trần 600 giây), và đầu ra được cắt giới hạn để không phình ngữ cảnh. Mọi lệnh đều qua cổng quyền trước khi chạy (xem tài liệu 16): allowlist kiểm tra tự chạy ở mode `auto`, lệnh phá hủy trong workspace phải hỏi, lệnh hủy diệt hệ thống bị chặn cứng ở mọi mode.

## PTY thật — thứ tự ưu tiên

Thứ tự nạp trong `coding-agent/src/agent/tools.js`:

1. **`@lydell/node-pty`** nếu native addon nạp được (thư viện cùng họ OpenCode dùng).
2. **util-linux `script`** (`/usr/bin/script`) — PTY thật qua tiện ích hệ thống, trả nguyên exit code nhờ cờ `-e`, đầu ra được bóc mã ANSI và chuẩn hóa xuống dòng.
3. Không có cả hai → spawn trực tiếp không PTY.

Tham số `pty: false` ép xuống đường không PTY (hữu ích khi muốn đầu ra sạch cho máy phân tích). PTY thật giúp chương trình con nhìn thấy terminal thật (kiểm tra `isatty`, màu sắc, tương tác hai chiều qua stdin), giống trải nghiệm chạy tay trên terminal hơn pipe thường.

Trên các máy lưu trữ FUSE (thẻ nhớ Android) native addon có thể không nạp được — khi đó đường `script` là dự phòng chính thức được thiết kế sẵn, không phải lỗi cấu hình.

## Chạy nền và điều khiển tiến trình

- Đặt `background: true` khi gọi shell để lệnh chạy nền (ví dụ dev server) mà không treo lượt agent.
- Quản lý tiến trình nền bằng `shell_status` (xem trạng thái/đầu ra tích lũy), `shell_write` (gửi thêm đầu vào cho tiến trình tương tác), `shell_kill` (dừng).
- Mỗi job nền gắn `jobId` và được giới hạn theo **tài khoản sở hữu** (`coding-agent/src/services/background-jobs.js`), tránh một người dùng điều khiển tiến trình của người khác. Ba công cụ quản lý này được phép chạy thẳng không cần hỏi duyệt.

## Lệnh shell trực tiếp từ giao diện

Gõ `!` ở đầu ô nhập trên trang Code để chạy shell ngay (qua `POST /api/coding/commands/shell`, cùng cổng quyền như shell của agent, kèm thẻ duyệt khi cần). Khối `` !`lệnh` `` trong file lệnh tùy chỉnh dùng chung cơ chế này.

## Lưu ý thực tế

- Timeout của một lệnh nền khác với việc chờ kết quả: lệnh nền trả về ngay jobId, agent dùng `shell_status` để theo dõi.
- Đầu ra dài bị cắt ở đuôi (chỉ giữ phần cuối liên quan) kèm exit code ở dòng đầu — đọc lỗi thường nằm ở phần đuôi đó.
- Không dùng shell để đọc/ghi bí mật: cổng quyền chặn đường dẫn `.env*` và các lệnh chạm thư mục hệ thống ở mọi chế độ.
