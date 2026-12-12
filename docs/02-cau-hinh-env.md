# 02 — Cấu hình bằng biến môi trường (.env)

## Nguyên tắc

Mọi khóa API chỉ nằm phía máy chủ. Thư viện `dotenv` nạp file `.env` đặt cạnh `package.json` khi `src/server.js` khởi động; trình duyệt không chứa key, không có ô nhập key cá nhân, và server **tuyệt đối không nhận API key từ trình duyệt gửi lên** (comment trong `src/server.js`).

## File mẫu

`.env.example` ở gốc dự án là khuôn duy nhất nên chép thành `.env`:

```bash
cp .env.example .env
```

Các biến có sẵn trong file mẫu:

| Biến | Bắt buộc | Ý nghĩa |
|---|---|---|
| `NVIDIA_API_KEY` | Có (mặc định) | Key NIM dạng `nvapi-...`, lấy tại build.nvidia.com → API Keys. Đây là nhà cung cấp dự phòng khi models.dev không tải được. |
| `TAVILY_API_KEY` | Không | Key tìm kiếm web; không điền vẫn dùng chế độ keyless của Tavily (giới hạn thấp hơn), điền thì xác thực Bearer. |
| `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `OPENROUTER_API_KEY`, `GROQ_API_KEY`, `DEEPSEEK_API_KEY`, `GOOGLE_API_KEY`, `MISTRAL_API_KEY`, `XAI_API_KEY` | Không | Khóa của từng nhà cung cấp trong models.dev. Chỉ nhà cung cấp có khóa trong môi trường mới xuất hiện ở danh sách chọn model. |
| Biến riêng của 289 nhà cung cấp còn lại trong models.dev | Không | Điền đúng tên biến mà models.dev khai cho nhà cung cấp đó (trường `env`). |
| `PROVIDER_BASE_URL_<PROVIDER_ID>` | Không | Ghi đè base URL của một nhà cung cấp, ví dụ `PROVIDER_BASE_URL_NVIDIA=...` (xem `overrideBaseUrl` trong `coding-agent/src/services/providers.js`). |
| `BROWSER_EXECUTABLE`, `LIGHTPANDA_BIN`, `OBSCURA_BIN`, `H5I_BIN` | Không | Đường dẫn binary cho từng nhân trình duyệt headless — xem [27-trinh-duyet-da-nhan.md](27-trinh-duyet-da-nhan.md). |
| `HOST` | Không | Địa chỉ nghe của server (mặc định `127.0.0.1:8080`); chỉ đổi khi triển khai thật sau reverse proxy. |

Một biến có thể chứa **nhiều khóa phân tách bằng dấu phẩy hoặc chấm phẩy** — server tách ra và xoay vòng khi gọi (`parseApiKeys`/`nextApiKey` trong `providers.js`), hữu ích khi một key bị giới hạn tần suất.

## Quy tắc an toàn

- `.env` thật nằm trong `.gitignore`; không commit, không chia sẻ, không gửi qua chat, không in ra log. Dòng log khởi động chỉ ghi "ĐÃ CÓ" hay chưa.
- Đổi `.env` xong phải khởi động lại server thì dotenv mới nạp giá trị mới.
- `GET /api/health` cho biết `hasServerKey` (đã có key NVIDIA hay chưa) mà không lộ nội dung key.
- File mẫu trong `config/examples/` của thư mục này chỉ minh họa **tên** biến, không chứa khóa thật. Xem ví dụ: `providers.multi.example.env`.

## Kiểm chứng sau khi cấu hình

```bash
npm run dev
curl http://127.0.0.1:8080/api/health
```

`hasServerKey: true` nghĩa là `NVIDIA_API_KEY` đã được nạp. Muốn kiểm tra nhà cung cấp khác, đăng nhập rồi xem danh sách model ở `GET /api/coding/models` (cần token) hoặc nút làm mới model trên giao diện.
