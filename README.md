# Chatbot AI Full-stack — Node.js + dotenv + SQLite + NVIDIA NIM

Quy trình **một đường duy nhất**: mọi tin nhắn đều phải đi qua máy chủ
Node.js rồi máy chủ mới gọi model. Trình duyệt **không chứa API key**,
người dùng cuối không nhập key ở bất cứ đâu — key chỉ nằm trong file
`.env` phía máy chủ, được thư viện **dotenv** nạp khi server khởi động.

```
Bạn gõ "xin chào" + bấm Gửi
        │
        ▼  ① POST /api/chat/stream        (trình duyệt → máy chủ Node)
máy chủ Nest.js ──② lấy lịch sử trong SQLite, đọc NVIDIA_API_KEY từ .env (dotenv)
        │
        ▼  ③ POST integrate.api.nvidia.com/v1/chat/completions (máy chủ → NVIDIA)
   Model Gemma / GLM / Nemotron... sinh câu trả lời (streaming)
        │
        ▼  ④ SSE stream ngược về trình duyệt; máy chủ lưu cả 2 tin vào SQLite
Bạn thấy câu trả lời hiện dần từng chữ
```

Trên giao diện, panel cài đặt có sơ đồ 4 bước này và **sáng lên theo thời
gian thực** khi bạn gửi tin: bước 1 lúc bạn bấm Gửi → bước 2 khi trình
duyệt gửi tới máy chủ → bước 3 khi máy chủ nối tới model → bước 4 khi
những chữ đầu tiên stream về.

## Chạy ứng dụng

Yêu cầu **Node ≥ 22**. Lần đầu chạy (cài thư viện cấu hình `dotenv`):

```bash
cd chatbot-web
npm install
```

Tạo file cấu hình bí mật phía máy chủ (xem mục API key bên dưới), rồi:

```bash
npm run dev                 # MẶC ĐỊNH khi phát triển: node --watch, tự restart khi sửa code
npm run start               # chỉ dùng khi chạy chính thức/không cần tự restart
```

Mở trình duyệt tại **http://127.0.0.1:8080**

Quy ước giai đoạn phát triển: **chỉ chạy `npm run dev`** cho tiện sửa
code, không dùng `npm run start` cho tới khi đưa lên thực tế. Lưu ý hai
lệnh không chạy cùng lúc được (trùng cổng 8080) — dừng lệnh này rồi mới
chạy lệnh kia.

> Trên một số máy (ví dụ thẻ nhớ Android dùng FUSE), `npm install` có thể
> lỗi ở bước tạo symlink `.bin` — khi đó hãy cài package trong thư mục tạm
> rồi chép thư mục `node_modules` vào project, hoặc chuyển project sang
> thư mục khác. Bản trong repo này đã kèm sẵn `node_modules/dotenv` để
> chạy ngay trên máy này.

## API key — chỉ ở phía máy chủ (dotenv)

1. Lấy key miễn phí tại <https://build.nvidia.com/explore/discover> → **API Keys** (dạng `nvapi-…`)
2. Trong thư mục `chatbot-web/`, tạo file tên **`.env`** với nội dung đúng 1 dòng:

   ```
   NVIDIA_API_KEY=nvapi-xxxx...key-thật-của-bạn...
   ```

   (Có file mẫu `.env.example` — chép nó thành `.env` rồi thay key thật vào.)
3. Khởi động lại `npm run dev` — thư viện `dotenv` tự đọc `.env` và nạp
   key vào `process.env.NVIDIA_API_KEY`. Dòng log khởi động sẽ ghi
   *"API key phía server (dotenv): ĐÃ CÓ"*.

Key **không bao giờ** xuất hiện trên giao diện, trong `localStorage`, hay
được trình duyệt gửi đi. File `.env` nằm trong `.gitignore` — đừng chia sẻ
hay commit nó. **Đừng gửi key qua đoạn chat với bất kỳ ai**, kể cả trợ lý AI.

Chưa cấu hình key mà người dùng gửi tin → máy chủ trả lỗi `503 no_api_key`
kèm hướng dẫn, giao diện hiển thị rõ trong khung chat.

## REST API của backend

| Endpoint | Mô tả |
|---|---|
| `GET /api/health` | Tình trạng server, `hasServerKey`, phiên bản Node |
| `POST /api/auth/register` | Đăng ký bằng tên đăng nhập + mật khẩu → trả token |
| `POST /api/auth/login` | Đăng nhập → trả token |
| `POST /api/auth/logout` | Đăng xuất (thu hồi token) |
| `GET /api/auth/me` | Thông tin tài khoản từ token hiện tại |
| `GET /api/settings` / `PUT /api/settings` | Cài đặt đã lưu theo tài khoản *(cần đăng nhập)*: model, style, deepThink, hướng dẫn tùy chỉnh của người dùng (không trả system prompt) |
| `GET /api/models` | Danh sách model **đã kiểm tra chạy được** (máy chủ probe từng model bằng tin "ping" ngắn; kết quả cache 24h trong DB, chưa có cache thì trả danh sách catalog đã lọc và kiểm tra nền) |
| `POST /api/models/probe` | Kiểm tra lại toàn bộ model ngay *(cần đăng nhập)* → `{working, total, probedAt}` |
| `POST /api/sessions` | Tạo đoạn chat mới *(cần đăng nhập)* → `{id, title, ...}` |
| `GET /api/sessions` | Liệt kê đoạn chat của tài khoản hiện tại *(cần đăng nhập)* |
| `GET /api/sessions/<id>` | Chi tiết đoạn chat + toàn bộ tin nhắn *(chỉ chủ sở hữu)* |
| `DELETE /api/sessions/<id>` | Xoá đoạn chat *(chỉ chủ sở hữu)* |
| `POST /api/chat/stream` | Đường đi bắt buộc của mọi tin nhắn: `{sessionId, message, model, style, deepThink?, webSearch?, customInstruction, attachments, history?}` → máy chủ gọi NVIDIA bằng key trong `.env`, stream SSE về trình duyệt. **Tìm kiếm web (agent loop, chỉ tài khoản):** khi `webSearch` bật, mô hình tự gọi công cụ `web_search`, máy chủ tìm trên DuckDuckGo (dự phòng Wikipedia) và đưa kết quả quay lại cho mô hình trả lời kèm nguồn. **Có đăng nhập:** lưu cả hai tin vào CSDL theo tài khoản. **Khách vãng lai (không token):** vẫn chat bình thường nhưng máy chủ không lưu gì — ngữ cảnh lấy từ `history` trình duyệt gửi kèm, file đính kèm chỉ xử lý trong bộ nhớ |

Không còn endpoint proxy gọi thẳng (`/v1/chat/completions` đã bị loại bỏ):
trình duyệt chỉ được nói chuyện với máy chủ qua `/api/*`, và chỉ máy chủ
mới được nói chuyện với NVIDIA.

## Đính kèm ảnh & tài liệu (nút +)

Bấm nút **+** bên trái ô nhập liệu (hoặc dán Ctrl+V / kéo-thả file vào
trang) để gắn tối đa 5 file, mỗi file tối đa 10MB. File đã chọn hiện
thumbnail/tên ở trên ô nhập, bấm × để bỏ trước khi gửi. Mọi thứ vẫn đi
theo đúng một đường: trình duyệt → máy chủ → model.

- **Ảnh** (png/jpg/webp/gif): trình duyệt thu nhỏ ảnh lớn xuống tối đa
  1568px, gửi dạng `image_url` tới model. Cần model thị giác — đã kiểm
  chứng chạy với `minimaxai/minimax-m3.1-flash`,
  `nvidia/nemotron-3.5-super-vl-120b-a12b` và
  `thinkingmachines/inkling-2-small` (nhận diện đúng cả ảnh test).
  Ảnh 1×1px quá nhỏ có thể bị model trả 422 "media could not be screened".
- **Tài liệu text** (.txt, .md, .csv, .json, code...): chữ được đọc tại
  trình duyệt (tối đa 60.000 ký tự/file) và gửi kèm vào ngữ cảnh.
- **PDF**: file gốc được gửi lên máy chủ; máy chủ tự trích xuất lớp chữ
  (giải nén stream + đọc các chuỗi `Tj/TJ`, không cần thư viện ngoài)
  rồi đưa vào ngữ cảnh. PDF dạng ảnh quét không có lớp chữ sẽ được báo
  rõ trong ngữ cảnh chứ không bịa nội dung.

Phía máy chủ: file gốc được lưu vào thư mục `uploads/` (đặt tên UUID),
metadata nằm trong bảng `attachments` gắn với tin nhắn và đoạn chat —
mở lại đoạn chat cũ vẫn thấy dòng `[Đính kèm: ...]` trong lịch sử.
Xoá đoạn chat trên giao diện cũng xoá file trên đĩa. Thư mục `uploads/`
không được phục vụ tĩnh qua HTTP.

## Cơ sở dữ liệu (SQLite)

File `chatbot.db` tự được tạo trong thư mục `data/` khi khởi động (qua
`node:sqlite` tích hợp sẵn của Node):

- `sessions(id, title, created_at, updated_at)`
- `messages(id, session_id, role, content, created_at)` — khoá ngoại về `sessions`, xoá session thì xoá tin theo
- `attachments(id, message_id, session_id, filename, mime_type, size_bytes, stored_path, kind, created_at)` — file đính kèm, bản gốc nằm trong thư mục `uploads/`
- `settings(key, value)` — model/temperature/system prompt dùng chung

Xoá lịch sử: dừng server rồi xoá `chatbot.db` (và `chatbot.db-wal/shm`).

## Model

NVIDIA thường xuyên **gỡ model cũ** (họ Llama 3.x đã bị gỡ trong năm 2026,
gọi sẽ lỗi HTTP 410) — nút **"Cập nhật danh sách model"** trong giao diện
nhờ máy chủ tải danh sách hiện hành qua `/api/models`.

Mặc định: `minimaxai/minimax-m3.1-flash` (đã kiểm chứng chạy được với
nhiều loại key). Lưu ý một số model trong danh sách chung (ví dụ Gemma)
có thể trả 404 "Function not found for account" nếu tài khoản/key của
máy chủ chưa được mở cho model đó — khi đó đổi sang model khác như
MiniMax hay Nemotron 3.5 Lightning. Danh sách trong dropdown chỉ gồm các
model **máy chủ đã kiểm chứng gọi được và trả lời được** (probe tự động,
cache 24h) — người dùng không tự nhập tên model khác ngoài danh sách này,
và máy chủ từ chối mọi tên model ngoài danh sách ở cả API chat lẫn settings.

## Cấu trúc thư mục

```
chatbot-web/
├── public/                # Frontend tĩnh — thứ duy nhất được phục vụ ra trình duyệt
│   ├── index.html         # Giao diện (không có ô nhập API key / model tùy ý)
│   ├── app.js             # Frontend: chỉ gọi /api/* qua máy chủ, quản lý session + tài khoản
│   └── style.css          # CSS (sáng/tối, responsive điện thoại)
├── src/                   # Backend: Nest.js + TypeScript trên lõi JavaScript cũ
│   ├── main.ts            # Entry point Nest.js: bootstrap, CORS, bộ lọc lỗi, cổng 8080
│   ├── modules/           # auth / chat / coding / static / bootstrap (controllers + services)
│   ├── handlers/          # Logic tuyến đường tách từ server.js cũ (giữ nguyên cho lõi JS)
│   ├── security/
│   │   └── guardrails.js  # Quy tắc gốc, phong cách, prompt phân cấp — chỉ phía máy chủ
│   └── services/
│       ├── search.js      # web_search (Tavily/DDG/Wikipedia) + web_fetch (chống SSRF)
│       └── attachments.js # Xử lý ảnh/PDF/tài liệu đính kèm, trích xuất chữ PDF
├── data/                  # Runtime data (gitignored) — không phục vụ tĩnh
│   ├── chatbot.db         # SQLite: users, sessions, messages, settings, attachments
│   └── uploads/           # File đính kèm gốc theo tài khoản
├── package.json           # Scripts: npm run dev (mặc định) / npm run start
├── package-lock.json
├── node_modules/          # Thư viện dotenv (tự sinh bởi npm install)
├── .env.example           # Mẫu cấu hình phía máy chủ (NVIDIA_API_KEY, TAVILY_API_KEY)
├── .env                   # Bí mật thật của bạn — tự tạo, nằm trong .gitignore
├── AGENTS.md              # Quy tắc làm việc của dự án
└── README.md
```

## Triển khai thật (khi lên server công khai)

- Đặt `NVIDIA_API_KEY` trong `.env` của máy chủ (dotenv nạp lúc khởi động)
  — key không bao giờ xuống tới trình duyệt.
- Thu hẹp CORS trong `src/main.ts` từ `*` xuống đúng domain của bạn, và cân
  nhắc thêm đăng nhập trước khi cho nhiều người dùng chung một máy chủ.
- Đổi `HOST=0.0.0.0` nếu cần nghe mọi giao diện mạng; chạy sau reverse
  proxy HTTPS (Nginx/Caddy) để bật TLS.
