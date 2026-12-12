# 15 — Ba chế độ làm việc: build / plan / explore

## Profile là gì

Profile là "cách làm việc" của một lượt agent, khai trong từng phiên và từng lượt gọi (`POST /api/coding/chat/stream` chấp nhận đúng ba giá trị `build|plan|explore`, mặc định `build`). Chỉ dẫn profile được thêm vào system prompt phía máy chủ (bảng `PROFILE_INSTRUCTIONS_CODING` trong `src/server.js`, bản tương ứng trong vòng lặp). Chọn profile trên trang Code bằng dropdown, hoặc lệnh `/profile build|plan|explore`.

## Ba chế độ và ranh giới cứng

| Chế độ | Được làm | Bị chặn cứng ở cổng quyền |
|---|---|---|
| **build** | Sửa file (`edit`/`write`/`patch`), chạy shell, dùng `execute`, tạo/xóa worktree — vẫn qua cổng quyền theo mode (ask/auto/accept) | Không có chặn theo profile; ranh giới do mode và chặn cứng quyết định |
| **plan** | Đọc, tìm kiếm, đọc web, dùng skill/subagent explore — phân tích và đề xuất kế hoạch | `edit`, `write`, `shell`, `patch`, `execute` bị `deny` thẳng |
| **explore** | Chỉ tìm/đọc: `read`, `glob`, `grep`, `websearch`, `webfetch`, `skill` | Cùng danh sách chặn như plan, cộng với không chạy lệnh nào |

Danh sách chặn nằm trong `evaluatePermission()` (`coding-agent/src/agent/permissions.js`) và trong `toolsForProfile()` (`tool-registry.js`): công cụ ghi/shell chỉ được quảng cáo cho `build`. Subagent con cũng bị giới hạn: không mở được profile cao hơn cha (bậc explore=0, plan=1, build=2).

## Khi nào dùng từng chế độ

- **explore**: trả lời "file nào xử lý X", lập bản đồ thư mục, đọc hiểu code trước khi giao việc — lượt an toàn để bắt đầu.
- **plan**: cần phương án/trình tự thay đổi mà chưa muốn động vào file; agent đọc và trình bày kế hoạch, người dùng duyệt phương án rồi mới chuyển build.
- **build**: khi nhiệm vụ đã rõ và chấp nhận sửa file/chạy lệnh (trong giới hạn mode quyền).

## Lệnh tùy chỉnh cũng mang profile

File lệnh `.md` trong `coding-agent/commands/` có thể khai `agent: plan` (ví dụ `audit.md` có sẵn) — khi chạy lệnh, trang Code tự đặt dropdown profile theo giá trị đó nếu thuộc ba giá trị hợp lệ. Xem [24-lenh-tuy-chinh.md](24-lenh-tuy-chinh.md).

## Lưu ý

Profile và **mode quyền** là hai trục độc lập: profile quyết định *loại công cụ được phép xuất hiện*, mode (`ask`/`auto`/`accept`) quyết định *lượt gọi đó có phải hỏi duyệt hay không*. Profile explore/plan chặn ghi ở mọi mode, kể cả accept — xem tài liệu 16.
