# 27 — Trình duyệt đa nhân: chrome / lightpanda / obscura / h5i

## Bốn nhân và thứ tự ưu tiên auto

Công cụ trình duyệt (`browser_open`, `browser_snapshot`, `browser_act`, `browser_screenshot`, `browser_close`) trong `coding-agent/src/services/browser.js` hỗ trợ bốn nhân, thứ tự ưu tiên khi `engine: "auto"` (hoặc bỏ trống): **chrome → lightpanda → obscura → h5i**.

Chọn tay một nhân chưa cài sẽ **báo lỗi rõ ràng chứ không tự rơi xuống nhân khác** — để người dùng biết đúng thứ mình yêu cầu đang thiếu. Nếu cả bốn đều chưa có, agent báo nguyên nhân thay vì đoán nội dung trang.

## Chọn nhân theo công việc (hướng dẫn trong mô tả công cụ)

- **h5i** — nhẹ nhất: đọc tài liệu, bấm liên kết, điền form cơ bản.
- **lightpanda / obscura** — trang thường cần chạy JavaScript.
- **chrome** — độ tương thích cao nhất.

## Cách cài / chỉ định từng nhân

Nhận diện binary theo tên trong `PATH` hoặc biến môi trường riêng (đặt trong `.env` phía máy chủ):

### chrome (Chromium qua CDP)

```bash
# một trong các tên sau trong PATH:
chromium, chromium-browser, google-chrome, google-chrome-stable, chrome
# hoặc trỏ thẳng tới file thực thi:
BROWSER_EXECUTABLE=/đường/dẫn/tới/chrome
```

Trên Debian/Ubuntu: `sudo apt install chromium` (tên gói tùy bản phân phối). Cơ chế chạy: khởi động với port tự do, đọc WebSocket URL từ stderr, điều khiển qua CDP tự viết; thư mục dữ liệu tạm riêng mỗi lần mở.

### lightpanda (CDP server)

- Tải binary lightpanda (lightpanda.io), đặt vào `PATH` với tên `lightpanda`, hoặc:

```bash
LIGHTPANDA_BIN=/đường/dẫn/tới/lightpanda
```

Chạy kiểu CDP server trên một port trống rồi dò endpoint theo thứ tự `/json/version` → `/devtools/browser` → gốc, dùng chung lớp `CdpBrowser` với chrome/obscura.

### obscura (CDP server)

```bash
OBSCURA_BIN=/đường/dẫn/tới/obscura
```

Khởi động bằng `serve --port <port>`. Lưu ý trong code: obscura không được truyền cờ cho phép mạng riêng tư — lớp `assertPublicUrl` chặn host nội bộ vì lý do an toàn (SSRF).

### h5i (CLI theo phiên, không phải CDP)

```bash
H5I_BIN=/đường/dẫn/tới/h5i
```

Nhận diện hai dạng: wrapper `h5i` (lệnh `h5i browser open <url> --allow <host>`, `browser snapshot`, `browser click @e3`...) và engine `h5i-browser` (github.com/nocompiler-dev/h5i-browser). Dạng của binary được dò một lần bằng `<bin> browser --help` rồi cache trong phiên. `browser_screenshot` với h5i dạng wrapper có thể không hỗ trợ tùy bản CLI — khi đó thông báo sẽ nói rõ và gợi ý dùng snapshot hoặc nhân chrome/lightpanda/obscura.

## Mã tham chiếu phần tử

`browser_open` trả bản chụp cấu trúc trang kèm mã `e0`, `e1`... cho từng phần tử tương tác được. Dùng mã này ở `browser_act` (click/type/navigate...). Hết hạn snapshot thì chụp lại bằng `browser_snapshot` trước khi thao tác tiếp.

## An toàn và quyền

- URL nội bộ/riêng tư bị chặn ở lớp mở trang (chống SSRF), kể cả với nhân CDP server.
- Mở trang và thao tác (`browser_open`, `browser_act`) cần duyệt ở mode `ask`/`auto`, tự chạy ở `accept`; chụp cấu trúc/ảnh/đóng trang hỏi ở `ask`, tự chạy ở `auto`/`accept` (xem tài liệu 16).
- File mẫu cấu hình: `config/examples/browser-engines.example.env`. Kịch bản dùng thử: `examples/browser-tasks/`.
