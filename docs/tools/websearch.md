# Công cụ `websearch` — tìm kiếm thông tin trên Internet

## Công việc phù hợp

Tìm dữ kiện mới/chưa chắc (tin tức, phiên bản phát hành, giá, tài liệu hiện hành) thay vì đoán từ trí nhớ. Chuỗi dự phòng phía máy chủ: Tavily (có `TAVILY_API_KEY` thì Bearer, không có thì keyless) → DuckDuckGo Lite → Wikipedia (vi/en theo dấu tiếng Việt trong truy vấn).

## Tham số chính

| Tham số | Ý nghĩa |
|---|---|
| `query` (bắt buộc) | Câu truy vấn ngắn gọn, bị cắt 300 ký tự phía máy chủ |

## Hành vi quyền hạn theo 3 chế độ

Cổng quyền (`coding-agent/src/agent/permissions.js`) luôn áp lớp chặn cứng trước: file bí mật (`.env...`, `id_rsa`, thư mục `secrets`...) bị từ chối đọc/sửa ở mọi chế độ, và lệnh phá huỷ hệ thống bị chặn cứng. Ba chế độ người dùng chọn trên giao diện:

| Chế độ | Hành vi với công cụ này |
|---|---|
| Hỏi trước (`ask`) | Cho luôn ở cả ba chế độ (chỉ đọc mạng, không chạm workspace). |
| Tự động có chặn (`auto`) | Cho luôn. |
| Chấp nhận tất cả (`accept`) | Cho luôn. |

Ngoài ra, profile `explore` và `plan` chỉ được đọc/phân tích: mọi công cụ sửa file hay chạy lệnh bị từ chối thẳng trong hai profile này, bất kể chế độ quyền.

## Ví dụ gọi

```json
{
  "name": "websearch",
  "arguments": { "query": "Node.js 22 node:sqlite release notes" }
}
```

## Lưu ý và bẫy thường gặp

- Truy vấn nên là cụm từ khoá ngắn, không viết cả câu hỏi dài và không đưa dữ liệu nội bộ/bí mật của dự án vào query (query đi ra ngoài máy chủ).
- Kết quả là snippet, chưa phải bằng chứng cuối: dùng `webfetch` đọc sâu nguồn quan trọng trước khi kết luận.
- Không dùng websearch thay cho đọc code trong workspace — sự thật về dự án nằm trong file, không nằm trên web.
- Khách (chưa đăng nhập) ở luồng chat thường bị bỏ qua tìm kiếm phía máy chủ; trong coding agent đã đăng nhập thì dùng bình thường.
