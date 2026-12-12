# 20 — Công cụ execute (Code Mode)

## Ý tưởng

Thay vì model gọi từng công cụ riêng lẻ qua nhiều vòng, công cụ `execute` cho model viết **một đoạn JavaScript** gọi lại các công cụ khác qua đối tượng `tools`, chạy trong một tiến trình con cách ly (`coding-agent/src/services/execute-runner.js`). Giảm số vòng gọi model khi nhiệm vụ gồm nhiều bước đọc/tìm đơn giản nối tiếp nhau.

## Cách chạy thật

- Cha nạp đoạn code của model ở dòng đầu qua stdin của tiến trình con; đoạn code chạy trong `vm` với sandbox duy nhất là `tools` và `console` đã rút gọn (chỉ `console.log` bị giới hạn độ dài/danh sách).
- Bên trong sandbox **không có** `require`, `process`, `fs` hay mạng trực tiếp: mọi lời gọi `tools.*` (read, glob, grep, edit, write, patch, shell, websearch, webfetch) được gửi về tiến trình cha qua stdout dạng NDJSON, cha áp **cổng quyền như một lời gọi công cụ bình thường**, rồi trả kết quả về qua stdin.
- Kết quả cuối và các dòng log được serialize giới hạn (kết quả tối đa 12.000 ký tự, kết quả từng lời gọi tối đa 16.000 ký tự, logs giữ 30 dòng cuối) rồi đưa lại cho model.
- Sandbox khóa sinh code động (`codeGeneration: {strings:false, wasm:false}`) để đoạn code không tự sinh thêm code ngoài tầm kiểm soát.

## Quyền hạn

- Chỉ profile **build** mới có công cụ `execute`.
- Ở mode `ask`, cả việc khởi chạy đoạn code cũng phải hỏi duyệt một lần ("mọi thao tác bên trong vẫn qua cổng quyền") — duyệt một lần không có nghĩa bỏ qua quyền của từng lời gọi `tools.*` bên trong.
- Tham số `timeout` giới hạn thời gian chạy của đoạn code con.

## Khi nào nên dùng / không nên dùng

Nên: gom nhiều lần đọc/tìm nối tiếp (ví dụ đọc ba file rồi grep một mẫu trong cả ba) vào một lần chạy, giảm vòng model. Không nên: thay thế một lời gọi công cụ đơn lẻ (thừa overhead khởi động tiến trình con), hay nhét logic nghiệp vụ dài vào sandbox — đoạn code của model nên ngắn, rõ ràng, và có `console.log` các bước trung gian quan trọng.

## Giới hạn thật

- Chỉ một tập công cụ hẹp được nối cầu (read/glob/grep/edit/write/patch/shell/websearch/webfetch) — không phải toàn bộ toolset; việc cần browser/MCP/subagent vẫn gọi trực tiếp ở vòng lặp chính.
- Lỗi trong đoạn code trả về dạng thông điệp lỗi rút gọn kèm logs cuối, thay vì stack trace đầy đủ — sửa code theo thông điệp đó rồi chạy lại.
