# 16 — Quyền hạn ba chế độ: hỏi trước / tự động có chặn / chấp nhận tất cả

## Ba chế độ người dùng chọn

Khai trong từng lượt (`permissionMode`: `ask` mặc định, `auto`, `accept`), thực thi bởi `evaluatePermission()` trong `coding-agent/src/agent/permissions.js`, chọn trên trang Code hoặc lệnh `/mode ask|auto|accept`:

| Chế độ | Ký hiệu | Hành vi |
|---|---|---|
| **Hỏi trước** | `ask` | Mọi sửa file, chạy lệnh, patch, execute, thao tác trình duyệt... đều dừng hiện thẻ duyệt (kèm diff với sửa file) để bấm Duyệt/Từ chối. Từ chối thì không ghi gì. Chỉ việc đọc trong workspace và các công cụ đọc thuần mới tự chạy. |
| **Tự động có chặn** | `auto` | Tự động trong workspace + allowlist lệnh kiểm tra (`npm test`, `npm run check`, `npm run build`, `npm run lint`, `node --check`, `node --test`, `git status/diff/log/show`, `ls`, `pwd`, `cat`). Lệnh lạ hoặc phá hủy (rm/find -delete/shred) phải hỏi. Đọc ra ngoài workspace hiện thẻ duyệt. |
| **Chấp nhận tất cả** | `accept` | Tự động toàn bộ kể cả xóa trong workspace, không hỏi — giao diện cảnh báo nguy hiểm màu đỏ. Đọc ngoài workspace cũng tự chạy. Vẫn không thoát jail và không đọc được file bí mật. |

## Chặn cứng — mọi chế độ đều không phá được

Trong `permissions.js`, cả ba chế độ đều bị chặn:

- **Không ghi ngoài workspace:** đường dẫn bị chuẩn hóa bằng realpath, chặn `../` và thoát qua symlink.
- **Không đọc/ghi file bí mật:** `isSecretPath()` chặn `.env*` (trừ `.env.example`), `id_rsa`, `id_ed25519`, `credentials.json`, và mọi thư mục `secret(s)`.
- **Lệnh hủy diệt hệ thống** (`HARD_DENY_COMMANDS`): `rm -rf` vào `/`, `~`, `$HOME`, các thư mục hệ thống; `sudo`/`su`/`doas`; `chmod 777`; `curl|sh`; `dd of=`; `mkfs`, `shutdown`...; ghi thẳng vào thư mục hệ thống; mẫu fork bomb.
- **Không lộ system prompt:** guardrail chỉ ở phía máy chủ, không bao giờ đưa xuống trình duyệt hay trả qua API.
- **Profile explore/plan** chặn ghi/chạy lệnh ở mọi mode (xem tài liệu 15).

## Đọc ra ngoài workspace — điểm tinh tế

Đọc ngoài workspace (qua `read`/`glob`/`grep` hoặc token đường dẫn trong lệnh shell) **không bị từ chối thẳng** ở `ask`/`auto`: nó thành một yêu cầu duyệt có lý do rõ ràng; chỉ `accept` mới đọc luôn. Ghi ra ngoài workspace thì ngược lại — bị deny ở mọi chế độ.

## Thẻ duyệt hoạt động thế nào

Khi cần duyệt, vòng lặp phát sự kiện chờ và treo lượt làm việc (có timeout và hủy theo nút Dừng). Người dùng bấm Duyệt/Từ chối qua `POST /api/coding/approvals/<id>`. Với khối shell `` !`lệnh` `` trong lệnh tùy chỉnh, quyết định được lưu tạm ở server (`shellApprovals`) và lượt gọi thứ hai kèm `approvalId` mới thực sự chạy — không giữ HTTP request mở chờ.

## Ngoại lệ đã được thiết kế

- `worktree_create`: hỏi ở `ask`, tự chạy ở `auto`/`accept`; `worktree_remove`: chỉ tự chạy ở `accept`, còn lại hỏi (và chặn khi còn thay đổi chưa commit nếu không force) — xem tài liệu 28.
- Công cụ `skill` được skill đã nạp cho phép qua `allowed-tools` thì lượt sau bỏ qua hỏi duyệt lại cho đúng các công cụ đó (xem tài liệu 23).
- Máy chủ MCP đánh dấu `trusted` trong `mcp.json` chạy luôn không hỏi ở `ask`/`auto`; máy chủ không trusted vẫn qua cổng quyền như mọi công cụ khác (xem tài liệu 25).
