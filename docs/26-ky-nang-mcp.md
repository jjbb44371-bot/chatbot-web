# 26 — Kỹ năng do máy chủ MCP cung cấp

## Extension skills của MCP

Ngoài công cụ thuần, máy chủ MCP có thể quảng cáo **kỹ năng** qua extension `io.modelcontextprotocol/skills`. Trong dự án, client MCP (`coding-agent/src/services/mcp-client.js`) nhận danh sách đó và quảng cáo cho model dưới dạng `<server>:<skill>` — tức skill có tiền tố tên máy chủ để tránh trùng với skill cục bộ.

## Nạp và kiểm chứng

- Skill MCP được nạp/kiểm chứng bằng digest qua SDK: client đối chiếu nội dung nhận được với digest máy chủ công bố trước khi đưa thân bài vào ngữ cảnh, để một máy chủ bị thay nội dung giữa chừng không lặng lẽ đổi hành vi của agent.
- Tên skill lấy từ frontmatter máy chủ trả (trường `name`) hoặc suy từ URI của skill resource nếu máy chủ không khai.
- Khi model gọi công cụ `skill` với id dạng `<server>:<skill>`, thân bài được nạp như skill cục bộ thông thường (giới hạn độ dài tương tự) và áp dụng cho lượt đó.

## Phân biệt với ba nguồn skill khác

| Nguồn | Quảng cáo tự động | Ghi chú |
|---|---|---|
| Skill trong dự án (`.coding-agent/skills`...) và tích hợp sẵn (`coding-agent/skills/`) | Có | Nguồn chính, xem tải liệu 23 |
| Skill global của người dùng (`~/.config/opencode/skills`...) | Không tự quảng cáo | Vẫn nạp được theo id khi nhắc trực tiếp |
| HTTP catalog trong `skills.json` | Có (nếu đã cấu hình) | Tải về cache `data/skill-cache/` |
| Skill do máy chủ MCP cung cấp (`<server>:<skill>`) | Có, kèm tiền tố server | Qua extension `io.modelcontextprotocol/skills`, kiểm chứng digest bằng SDK |

## Quyền và `allowed-tools`

Frontmatter của skill (kể cả skill MCP nếu có khai) có thể chứa `allowed-tools`: các công cụ được liệt kê chạy thẳng trong lượt sau khi nạp skill mà không hỏi duyệt lại. Đây là ngoại lệ có chủ đích để skill chuyên dụng không bị hỏi lại từng bước nhỏ — nhưng các chặn cứng của cổng quyền (file bí mật, phá hủy hệ thống, thoát workspace) vẫn áp dụng, không bị `allowed-tools` vô hiệu hóa.

## Khi nào một máy chủ MCP nên cung cấp skill

Khi tập hướng dẫn đi kèm công cụ đủ dài và có điều kiện dùng (ví dụ quy trình truy cập một hệ thống nội bộ chỉ qua công cụ của máy chủ đó). Nếu chỉ là vài công cụ đơn lẻ, khai công cụ thuần là đủ — skill thêm được là bối cảnh nghiệp vụ đi kèm, không phải lớp bọc hình thức.

## Giới hạn hiện tại

- OAuth cho máy chủ MCP chưa triển khai (xem mục 25), nên skill MCP hiện chỉ đi cùng kết nối tĩnh/stdio đã tin cậy, không có luồng cấp quyền theo người dùng.
- Skill MCP chỉ hoạt động khi máy chủ đang kết nối được quảng cáo; máy chủ tắt thì id `<server>:<skill>` không còn phân giải được.
