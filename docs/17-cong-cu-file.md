# 17 — Công cụ file: read / glob / grep / edit / write / patch

## Nguyên tắc chung

Mọi công cụ file nằm trong `coding-agent/src/agent/tools.js`, đều bị **jail theo realpath** trong workspace đã chọn: chuẩn hóa đường dẫn, chặn thoát ra ngoài (kể cả symlink). Mọi sửa file đều được xem trước dưới dạng **diff** trên thẻ duyệt; bị từ chối thì không ghi gì, và trạng thái trước khi sửa được chụp để `/undo` khôi phục (xem tài liệu 29).

## Các công cụ đọc

- **`read`** — đọc file theo trang (`offset`/`limit`), liệt kê thư mục, đọc ảnh cho model thị giác, trích chữ PDF (pdfjs-dist nạp lười, dự phòng bộ trích xuất tự viết). File bí mật bị chặn trước khi đọc.
- **`glob`** — tìm file theo mẫu đường dẫn, dùng `picomatch` cho include pattern; bỏ qua thư mục nặng `node_modules`, `.git`, `data`, `dist`, `build`, `.next`.
- **`grep`** — tìm chuỗi trong file với các tùy chọn `literal` (tìm nguyên văn), `include` (giới hạn loại file), `caseSensitive`, `limit` số dòng kết quả. Kết quả trả dạng `đường-dẫn:số-dòng:nội-dung` ngắn gọn.

## Các công cụ ghi (chỉ profile build)

- **`edit`** — thay một khối văn bản cũ bằng khối mới trong một file, kèm tùy chọn `replaceAll`. Khối cũ phải khớp đúng; không khớp nhiều chỗ mà không bật replaceAll thì báo lỗi thay vì đoán.
- **`write`** — tạo mới hoặc ghi đè toàn bộ một file.
- **`patch`** — áp một bản vá nhiều file trong một lần, định dạng gồm các đầu mục `*** Add File:` / `*** Update File:` / `*** Delete File:`. Cổng quyền kiểm tra mọi file đích: chạm file bí mật hoặc ra ngoài workspace là deny toàn bộ patch. Đây cũng là định dạng thư viện `diff` dùng để hiển thị preview.

## Gắn file vào nhiệm vụ từ giao diện

Trên trang Code, gõ `@` mở danh sách file của workspace (`GET /api/coding/files`, tối đa 500 file, sâu 6 cấp, bỏ `node_modules/.git/dist/.next`), chọn file để gắn; kèm được khoảng dòng dạng `@src/server.js#100-160`. Nội dung file gắn được đọc qua `GET /api/coding/read-file` với `offset`/`limit` tương ứng và đưa vào ngữ cảnh nhiệm vụ.

## Ảnh và PDF qua công cụ read

Đọc ảnh trả ảnh cho model thị giác (chuyển sang model dự phòng nếu model chính không có vision — xem tài liệu 12). Đọc PDF trích lớp chữ tối đa 100 trang đầu; PDF ảnh quét không có chữ sẽ báo rõ thay vì bịa nội dung.

## Lỗi thường gặp của nhóm này

- "Khối cũ không khớp": file đã đổi từ lần đọc trước — đọc lại đúng đoạn rồi sửa.
- "Nằm ngoài workspace": đường dẫn tuyệt đối/`../`/symlink thoát jail — dùng đường dẫn tương đối trong workspace.
- Bị deny bí mật: tên file kiểu `.env` — `.env.example` là ngoại lệ duy nhất được đọc.
