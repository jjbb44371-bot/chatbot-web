# 23 — Kỹ năng (skill) theo chuẩn Agent Skills

## Skill là gì

Một kỹ năng là **một thư mục chứa `SKILL.md`** với frontmatter YAML gồm ít nhất `name` + `description`, thân bài là hướng dẫn để model áp theo khi nhiệm vụ khớp. Chuẩn Agent Skills áp dụng progressive disclosure: thư mục skill còn có thể chứa `scripts/`, `references/`, `assets/` được nạp dần khi cần, thay vì nhồi mọi thứ vào ngay từ đầu. Bộ nạp nằm trong `coding-agent/src/services/skills.js`.

## Nguồn quét và thứ tự thắng

Từ trước tới sau (nguồn trước thắng khi trùng id):

1. Nguồn cấu hình trong `skills.json`: thư mục dự án `.coding-agent/skills.json` rồi toàn cục `coding-agent/skills.json` (mục `sources` hoặc `skills`, mỗi phần tử là đường dẫn tương đối/tuyệt đối, `~/...`, hoặc URL HTTP catalog).
2. Thư mục dự án: `.coding-agent/skills`, `.opencode/skills`, `.claude/skills`, `.agents/skills` trong workspace **và quét lên các thư mục cha**.
3. Thư mục global của người dùng: `~/.config/opencode/skills`, `~/.claude/skills`, `~/.agents/skills`.
4. Thư mục tích hợp sẵn `coding-agent/skills/` (nơi có skill mẫu `viet-hoa-code`).

Ngoài dạng thư mục/`SKILL.md`, còn nhận dạng tương thích OpenCode: file phẳng `<id>.md` ở gốc thư mục skills, và `SKILL.md` lồng trong thư mục nhóm (id là tên thư mục lá).

## Chuẩn kiểm chứng (validation)

`validateSkill()` phát cảnh báo (không chặn nạp) khi: thiếu `name`; `name` không khớp mẫu 1–64 ký tự `[a-z0-9-]` không đầu/cuối là `-` và không có `--`; `name` không trùng tên thư mục lá; thiếu `description` (sẽ không được quảng cáo cho model); `description` dài hơn 1024 ký tự. Thân bài bị giới hạn 500 dòng / 30.000 ký tự khi nạp.

Các trường tùy chọn được nhận: `license`, `compatibility` (tối đa 500 ký tự), `allowed-tools` (danh sách công cụ được chạy thẳng sau khi nạp skill mà không hỏi duyệt lại), `metadata`, và cờ ẩn quảng cáo tự động qua `opencode/autoinvoke: "false"` hoặc `disable-model-invocation: "true"`.

## Cách dùng

- Model thấy danh sách skill đã được quảng cáo (chỉ skill thuộc dự án, tích hợp sẵn, hoặc catalog đã cấu hình mới tự quảng cáo; skill global của người dùng vẫn nạp được theo id khi nhắc trực tiếp) trong ngữ cảnh workspace.
- Khi phù hợp, model gọi công cụ `skill` với `id` để nạp thân bài vào ngữ cảnh lượt đó.
- Người dùng cũng có thể viết một skill mới: tạo thư mục con trong `coding-agent/skills/<tên-kebab>/SKILL.md` với `name` trùng tên thư mục, `description` một câu nêu rõ việc gì + khi nào dùng. Bộ skill mới trong thư mục này của dự án nằm ở `coding-agent/skills/` (ví dụ `debugging`, `viet-test`, `code-review`...).

## HTTP catalog

Nguồn khai URL trong `skills.json` được tải về cache tại `coding-agent/data/skill-cache/` (giới hạn mỗi file 1MB, tối đa 50 mục). Đây là cơ chế cho phép dùng kho skill từ xa theo mẫu OpenCode.

## Bảo lưu

Thân bài bị giới hạn và frontmatter lỏng tay một cách cố ý (cảnh báo thay vì chặn cứng) theo cách runtime của OpenCode V2 vẫn linh hoạt — nhưng khi viết skill mới trong dự án này, hãy tôn trọng chuẩn tối thiểu: tên trùng thư mục, description một câu rõ ràng, hướng dẫn dạng mệnh lệnh ngắn gọn.
