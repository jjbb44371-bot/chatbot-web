# 24 — Lệnh tùy chỉnh (custom commands) gõ bằng `/`

## Hai loại lệnh trên trang Code

- **Lệnh dựng sẵn** chạy ngay trong trình duyệt: `/new`, `/sessions`, `/rename`, `/clear`, `/compact`, `/export`, `/stop`, `/help`, `/model`, `/models`, `/profile`, `/mode`, `/goal`, `/schedule`, `/undo`, `/redo`, `/btw`, `/mcp`... (danh sách trong `builtinCommands()` của `public/code.js`).
- **Lệnh tùy chỉnh** từ file Markdown: thân file là mẫu nhiệm vụ được gửi cho agent sau khi thay đối số. Đây là phần tài liệu này nói tới.

## Khai báo một lệnh

File `<tên-lệnh>.md` đặt trong `<workspace>/.coding-agent/commands/` (thắng trước), `<workspace>/.opencode/commands/`, hoặc toàn cục `coding-agent/commands/`. Tên lệnh là tên file bỏ đuôi `.md` (thư mục con tạo lệnh nhóm dạng `nhóm/tên`). Parser là `parseCodingCommandFile()` trong `src/server.js`:

```markdown
---
description: Audit code tìm lỗi và thiếu test
agent: plan
---
Audit $ARGUMENTS: rà soát kỹ để tìm lỗi, lỗ hổng bảo mật và phần thiếu test...
```

Các trường frontmatter hợp lệ: `description` (mô tả ở bảng lệnh), `agent` (chỉ áp dụng khi là `build|plan|explore` — tự đặt dropdown profile khi chạy lệnh), `model` (chỉ áp khi có trong danh sách chọn model hiện tại), `subagent: true` (ủy thác cho subagent, lúc chạy được xử lý ở tầng agent).

## Thay đối số trong thân mẫu

Khi người dùng gõ `/ten-lenh doi-so-1 doi-so-2...`:

- `$ARGUMENTS` → toàn bộ phần đối số sau tên lệnh.
- `$1` .. `$n` → từng đối số theo vị trí (tách bằng `parsePositionalArgs`).
- Nếu mẫu không có placeholder nào mà người dùng vẫn gõ thêm đối số, đối số được nối thêm vào cuối mẫu nhiệm vụ.

## Khối shell `` !`lệnh` ``

Đoạn viết dạng `` !`git status --short` `` trong thân mẫu được chạy **trước** qua máy chủ (`POST /api/coding/commands/shell`, qua cổng quyền như shell thường, kèm thẻ duyệt khi mode cần hỏi), rồi đầu ra được thay vào đúng vị trí khối đó trong mẫu nhiệm vụ. Đối số cũng được thay ngay trong lệnh shell (`$ARGUMENTS`, `$1`...) trước khi chạy. Từ chối chạy khối shell thì chỗ đó thành ghi chú "(Người dùng đã từ chối chạy lệnh shell trong mẫu lệnh.)".

Ví dụ mẫu có sẵn trong bộ lệnh mới của dự án (`coding-agent/commands/git-status-summary.md`): liệt kê thay đổi chưa commit bằng khối shell rồi nhờ agent tóm tắt.

## Thứ tự thắng khi trùng tên

Workspace `.coding-agent/commands` thắng toàn cục `coding-agent/commands` (bộ quét `discoverCodingCommands` giữ bản đầu tiên gặp theo thứ tự nguồn). Muốn ghi đè một lệnh toàn cục cho riêng một dự án: đặt file cùng tên vào workspace của dự án đó.

## Khám phá và gỡ lỗi

- `GET /api/coding/commands?workspace=...` trả danh sách lệnh server nhìn thấy cho workspace hiện tại.
- Lệnh không hiện: kiểm tra thư mục đúng, đuôi `.md`, frontmatter YAML không vỡ (parser hỏng thì bỏ qua file đó chứ không báo lỗi ầm).
- Lệnh chạy nhưng profile/mode không như ý: nhớ `agent:` chỉ đổi profile, quyền chạy vẫn theo mode đang chọn trên trang.
