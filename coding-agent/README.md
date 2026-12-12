# Coding Agent — tự xây từ đầu bằng Node.js

Một coding agent (tác nhân AI lập trình) tự viết hoàn toàn bằng Node.js
(thư viện chuẩn + `dotenv`; riêng giao tiếp MCP dùng SDK chính thức của
Anthropic `@modelcontextprotocol/client` bản v2, ghim `^2.3.0` vì các bản
2.0.0-2.2.0 rò rỉ header/body qua redirect chéo origin; một số công cụ dùng
thư viện nhỏ thuần JavaScript — `diff`, `picomatch`, `gray-matter`,
`htmlparser2`, `pdfjs-dist`, `@lydell/node-pty` — còn vòng lặp và cổng
quyền vẫn tự viết), không dùng framework agent có sẵn
(không LangChain/OpenHands/Pydantic AI). Nằm trong thư mục riêng
`chatbot-web/coding-agent/`, mở từ mục **Code** trong phần cài đặt của
chatbot và dùng chung tài khoản đăng nhập với chatbot.

## Coding agent là gì?

Khác chatbot thường (chỉ trả lời bằng chữ), coding agent làm việc theo
**vòng lặp hành động**: nhận nhiệm vụ → tìm hiểu code → sửa file → chạy
kiểm tra → đọc lỗi → tự sửa tiếp, cho đến khi kiểm tra đạt. Model chỉ là
bộ não; phần đáng xây nhất là *harness* bao quanh nó: công cụ, quyền hạn,
ngữ cảnh và cơ chế kiểm chứng.

## Cách chạy

Không có máy chủ riêng thứ hai: toàn bộ dự án chỉ chạy **một máy chủ duy nhất**
ở cổng 8080 (máy chủ của chatbot nạp lõi coding-agent trong thư mục này
và phục vụ trang `/code.html`). Cách chạy ở thư mục cha:

```bash
cd chatbot-web
npm run dev        # mặc định phát triển (xem ../AGENTS.md mục 2)
```

Mở http://127.0.0.1:8080/code.html — cùng origin với chatbot nên dùng
chung phiên đăng nhập qua localStorage, không cần truyền token trên URL.
Thư mục này không có `package.json`/server riêng để chạy độc lập.

## Ba chế độ quyền

| Chế độ | Hành vi |
|---|---|
| **Hỏi trước** | Sửa file và chạy lệnh đều dừng chờ bạn bấm Duyệt/Từ chối |
| **Tự động có chặn** | Tự động đọc/tìm/sửa trong workspace + chạy các lệnh kiểm tra trong allowlist (`npm test`, `npm run check`, `git status/diff`…); lệnh lạ phải hỏi, lệnh nguy hiểm bị chặn cứng |
| **Chấp nhận tất cả** | Tự động toàn bộ không hỏi (nguy hiểm — giao diện cảnh báo đỏ); vẫn không thoát được thư mục workspace và không đọc được file bí mật |

## Công cụ của agent

Tên công cụ khớp với bộ tên của OpenCode: `read` (đọc file theo trang
offset/limit, liệt kê thư mục, đọc ảnh cho model thị giác, trích chữ PDF),
`glob`, `grep` (literal/include/caseSensitive/limit), `edit` (kèm
replaceAll), `write`, `patch` (vá nhiều file một lần), `shell` (workdir/
timeout, chạy nền bằng `background` + `shell_status`/`shell_kill`),
`websearch` (Tavily → DuckDuckGo → Wikipedia), `webfetch` (đọc URL, chặn
địa chỉ nội bộ), `question` (agent hỏi người dùng bằng thẻ lựa chọn),
`subagent`, `skill`, `execute` (Code Mode: JavaScript gọi lại các công cụ
qua cầu nối cách ly), `browser_*` (Chromium headless qua CDP tự viết; cần
máy chủ có Chromium hoặc `BROWSER_EXECUTABLE`), `worktree_*` và các công
cụ MCP khai trong `mcp.json` (transport stdio hoặc Streamable HTTP, qua
cổng quyền như mọi công cụ khác). Khai máy chủ HTTP bằng
`{"name":"...","transport":"http","url":"https://.../mcp","headers":{"Authorization":"env:TOKEN"}}`
— giá trị header dạng `env:TEN_BIEN` được lấy từ biến môi trường phía máy
chủ nên file cấu hình không chứa bí mật. Client đàm phán phiên bản giao
thức ở chế độ `auto` (thử bản 2026-07-28 trước, lùi về 2025 khi máy chủ
không hỗ trợ; từng máy chủ có thể khai `"versionNegotiation":"pin:2026-07-28"`
để ép cứng, hoặc `"versionNegotiation":"legacy"` để bỏ qua bước dò với máy
chủ đã biết là đời cũ) và lệnh `/mcp` hiển thị era `modern`/`legacy` của từng kết nối.
OAuth cho máy chủ MCP chưa triển khai trong đợt này — khi cần sẽ khai khối
`oauth` gồm `issuer`, `clientId`/`clientSecret` dạng `env:...` và `scopes`.

Kỹ năng (`skill`) theo chuẩn Agent Skills: mỗi kỹ năng là thư mục chứa
`SKILL.md` với frontmatter `name` + `description`; thư mục còn có thể chứa
`scripts/`, `references/`, `assets/` được nạp dần khi cần. Nguồn quét gồm
`<workspace>/.coding-agent/skills`, `.opencode/skills`, `.claude/skills`,
`.agents/skills` (kể cả dạng file phẳng `<id>.md` tương thích OpenCode, có
quét lên các thư mục cha của workspace), thư mục `skills/` tích hợp sẵn của
coding-agent, và HTTP catalog khai trong `skills.json` (tải về cache tại
`data/skill-cache/`). Kỹ năng do máy chủ MCP cung cấp qua extension
`io.modelcontextprotocol/skills` được quảng cáo dạng `<server>:<skill>` và
nạp/kiểm chứng digest bằng SDK. Trường `allowed-tools` trong frontmatter
cho phép các công cụ được liệt kê chạy thẳng trong lượt sau khi nạp skill mà
không hỏi duyệt lại. Chỉ kỹ năng thuộc dự án hoặc tích hợp sẵn (và catalog
đã cấu hình) mới được quảng cáo tự động cho model; kỹ năng ở thư mục
global của người dùng vẫn nạp được theo id khi nhắc trực tiếp.

Trang Code có hệ thống lệnh gõ `/` trong ô nhập: lệnh dựng sẵn
(`/new`, `/clear`, `/compact`, `/goal`, `/schedule`, `/undo`, `/btw`,
`/mcp`...) và lệnh tuỳ chỉnh từ file Markdown trong
`<workspace>/.coding-agent/commands/` hoặc `coding-agent/commands/`
(`$ARGUMENTS`, `$1..$n`, khối `` !`lệnh` `` qua cổng quyền). Gõ `!` ở đầu
ô nhập để chạy shell trực tiếp; gõ `@` để gắn file (kèm `#dòng-đầu-cuối`).

## Cấu trúc

```
coding-agent/
├── src/
│   ├── db.js               # SQLite riêng: sessions + events + lịch hẹn (schedules)
│   ├── security/guardrails.js  # Quy tắc gốc phía máy chủ cho coding agent
│   ├── services/
│   │   ├── llm.js              # Gọi NVIDIA, chuẩn hoá tool-calls, thử lại khi 429
│   │   ├── search.js           # websearch/webfetch phía máy chủ (chặn SSRF)
│   │   ├── background-jobs.js  # Tiến trình shell chạy nền (jobId, xem output, dừng)
│   │   ├── skills.js           # Khám phá/nạp SKILL.md theo workspace
│   │   ├── mcp-client.js       # Client MCP bằng SDK chính thức của Anthropic
│   │   ├── execute-runner.js   # Tiến trình con cách ly cho công cụ execute
│   │   └── browser.js          # Trình duyệt headless qua CDP tự viết
│   └── agent/
│       ├── loop.js         # Vòng lặp agent + cổng duyệt/hỏi + goal reviewer
│       ├── tools.js        # Thực thi công cụ trong workspace (jail theo realpath)
│       └── permissions.js  # Rule allow/ask/deny theo chế độ + chặn cứng
├── commands/               # Lệnh tuỳ chỉnh toàn cục cho trang Code (file .md)
├── skills/                 # Skill toàn cục mẫu (mỗi skill một thư mục SKILL.md)
├── mcp.json                # Khai báo máy chủ MCP (tên, lệnh chạy, trusted) — không chứa bí mật
├── workspace/sample-app/   # Dự án mẫu có test sai sẵn để thử agent
└── data/                   # coding.db (gitignored)
```
