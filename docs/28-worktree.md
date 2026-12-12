# 28 — Git worktree trong workspace

## Worktree là gì ở đây

Git worktree cho phép một repo có nhiều thư mục làm việc độc lập cùng chia sẻ lịch sử. Trong coding agent, công cụ `worktree_*` (thực thi trong `coding-agent/src/agent/tools.js`) tạo các worktree con tại `.worktrees/<name>` bên trong workspace, từ `HEAD` hiện tại — dùng khi cần làm việc song song tách biệt mà không đụng vào thư mục chính.

## Ba công cụ

- **`worktree_create`** — tạo worktree mới `.worktrees/<name>` từ HEAD hiện tại. Workspace phải nằm trong một git repo, nếu không báo lỗi rõ. Tên chỉ gồm chữ, số, dấu `. _ -`, không chứa đường dẫn.
- **`worktree_list`** — liệt kê các worktree của repo (đọc porcelain output của `git worktree list`).
- **`worktree_remove`** — xóa worktree theo tên; có thể kèm `force=true`.

## Quyền theo từng thao tác (`permissions.js`)

- `worktree_create`: ở mode `ask` phải duyệt trước; `auto`/`accept` tự chạy.
- `worktree_remove`: chỉ `accept` mới tự chạy; `ask`/`auto` đều hỏi — vì xóa worktree có thay đổi chưa commit là hành động phá hủy dữ liệu. Nếu còn thay đổi chưa commit mà không force, git từ chối và agent báo lại; chỉ người dùng duyệt force rõ ràng mới xóa.
- `worktree_list`: đọc thuần, chạy thẳng.

Tất cả chỉ có ở profile **build** (theo `tool-registry.js`): explore/plan không tạo/xóa worktree.

## Quy trình dùng điển hình

1. `worktree_list` xem đã có worktree nào chưa.
2. `worktree_create` với tên ngắn gọn (ví dụ `fix-login`), đợi duyệt nếu mode `ask`.
3. Đặt workspace của phiên sang `.worktrees/fix-login` để agent sửa/thử trong nhánh tách biệt.
4. Xong việc: rà soát thay đổi trong worktree, commit/chuyển giao kết quả, rồi `worktree_remove` (force chỉ khi chắc chắn bỏ thay đổi dở).

## Giới hạn thật

- Không tự tạo worktree khi workspace không phải git repo — agent báo lỗi thay vì tự `git init`.
- Tên chứa `/` hoặc ký tự lạ bị từ chối trước khi chạm git.
- Worktree vẫn nằm trong jail của workspace gốc (`.worktrees/`), nên các chặn cứng về bí mật và ghi ngoài workspace vẫn áp dụng; binary `git` được gọi qua `execFile` với danh sách tham số rõ ràng, không qua shell.
