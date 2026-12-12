# 19 — Tiến trình nền (background jobs)

## Khi nào cần chạy nền

Một số lệnh không bao giờ kết thúc nhanh: dev server, watcher, build dài, hoặc tiến trình chờ đầu vào tương tác. Công cụ `shell` có tùy chọn `background` để giao lệnh cho hệ thống quản lý tiến trình nền trong `coding-agent/src/services/background-jobs.js`; lượt agent nhận lại `jobId` và tiếp tục làm việc khác thay vì treo tới timeout.

## Vòng đời một job

1. **Khởi tạo:** `startJob()` nhận `{userId, workspaceRoot, command, args, workdir, timeout, pty}` — cwd bị giới hạn trong workspace, PTY dùng cùng thứ tự ưu tiên node-pty → `script` → pipe như shell thường (xem tài liệu 18).
2. **Theo dõi:** `shell_status` với `jobId` trả trạng thái (đang chạy/đã xong/bị giết), exit code nếu có, và đầu ra tích lũy đã cắt giới hạn.
3. **Tương tác:** `shell_write` gửi thêm dữ liệu vào stdin của job (hữu ích với tiến trình chờ nhập như REPL hay lệnh hỏi xác nhận).
4. **Kết thúc:** job xong tự giữ lại đầu ra một thời gian để đọc lần cuối; `shell_kill` dừng chủ động khi không cần nữa.

## Cách ly theo tài khoản

Mỗi job gắn với `userId` của người khởi tạo và chỉ chủ sở hữu mới xem/gửi/dừng được job đó — cùng nguyên tắc cách ly phiên theo tài khoản của toàn dự án. Ba công cụ quản lý job này được cổng quyền cho chạy thẳng (không hỏi duyệt) vì chúng chỉ tác động lên tiến trình của chính người dùng trong workspace của họ.

## Dùng đúng cách trong nhiệm vụ agent

- Lệnh ngắn kiểm tra (test, check) → chạy thường, chặn tối đa 600s.
- Server/dev watcher → chạy nền, xác nhận nó lên bằng `shell_status`, làm việc khác, xong thì `shell_kill` khi không cần nữa. Đừng quên giết: tiến trình nền sống tới khi bị giết hoặc server khởi động lại.
- Lệnh cần tương tác qua lại (REPL, npm init hỏi đáp) → chạy nền + `shell_write` từng bước.

## Giới hạn thật

- Đầu ra job được lưu có giới hạn (chỉ giữ phần đuôi đã cắt) — log dài hàng nghìn dòng sẽ mất phần đầu; muốn giữ log đầy đủ thì ghi ra file trong workspace bằng chính lệnh đó.
- Job nền **không** chịu trách nhiệm tự khởi động lại khi server restart; phiên làm việc mới muốn dùng lại phải tạo job mới.
- Timeout cấu hình cho job nền ngăn tiến trình treo vô hạn bị bỏ quên hoàn toàn, nhưng giá trị mặc định dài — chủ động `shell_kill` các job không còn cần.
