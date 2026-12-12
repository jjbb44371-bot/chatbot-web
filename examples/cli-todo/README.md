# cli-todo — CLI todo bằng Node thuần

Ứng dụng dòng lệnh quản lý việc cần làm, lưu JSON trên đĩa. Không cần cài dependency.

## Chạy

```bash
cd examples/cli-todo
node todo.mjs add "Mua sữa" --priority high
node todo.mjs list --pending
node todo.mjs search sữa
node todo.mjs done 1
node todo.mjs stats
node todo.mjs remove 1
node todo.mjs clear-done
```

File dữ liệu mặc định là `todos.json` ở thư mục hiện tại; đổi bằng `--file <đường-dẫn>`
hoặc biến môi trường `TODO_FILE`.

## Test

```bash
node --test test.mjs
node --check todo.mjs
```

## Cấu trúc

- `todo.mjs` — điểm vào CLI, điều phối lệnh.
- `lib/store.mjs` — `TodoStore`: load/save JSON (ghi file tạm rồi rename).
- `lib/validate.mjs` — kiểm chứng tiêu đề / ưu tiên / id.
- `lib/format.mjs` — định dạng dòng todo, danh sách và thống kê.
- `lib/parse-args.mjs` — phân tích đối số (`--priority=high`, `--pending`, …).
- `lib/filter.mjs` — lọc theo trạng thái/ưu tiên/từ khoá, sắp xếp hiển thị.
- `test.mjs` — test bằng `node:test`, dùng thư mục tạm nên không đụng dữ liệu thật.
