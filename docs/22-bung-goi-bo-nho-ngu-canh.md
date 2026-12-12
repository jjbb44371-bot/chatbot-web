# 22 — Nén, cắt và tràn bộ nhớ ngữ cảnh (compact / trim / overflow)

Ba cơ chế khác nhau cùng giải một bài toán: ngữ cảnh có hạn trong khi phiên làm việc và kết quả công cụ phình dần. Đều nằm trong `coding-agent/src/agent/loop.js` và các route trên phiên trong `src/server.js`.

## 1) Trim kết quả công cụ cũ — mỗi lần gọi model

`trimHistoryForModel(messages)`: khi gửi cho model, mọi kết quả công cụ **trừ 4 kết quả gần nhất** bị cắt còn 600 ký tự đầu. Bản gốc trong timeline của phiên không bị sửa — chỉ bản gửi cho model bị rút gọn. Đây là lớp rẻ nhất, chạy âm thầm mỗi vòng.

## 2) Tự nén theo ước lượng token — một lần mỗi lượt

Khi `estimateContextTokens(messages)` (tổng độ dài JSON của từng tin chia 4, phần tử ảnh tính 1000 token/phần tử) vượt **70%** giới hạn context của model và hội thoại dài hơn 12 tin:

- Phần cũ đầu phiên được tóm tắt bằng một lượt gọi model riêng (system prompt chuyên trách nén: giữ mục tiêu, file đã đọc/sửa, quyết định đã chốt, lỗi còn tồn tại, bước tiếp theo; tối đa 800 token đầu ra, văn bản lấy tối đa 12.000 ký tự cuối).
- Điểm cắt lùi cẩn thận để không cắt giữa cặp `assistant tool_calls` và kết quả `tool` tương ứng.
- Đầu hệ thống (guardrail + ngữ cảnh workspace) và vài tin cuối được giữ nguyên vẹn; bản tóm tắt chèn thành một tin user ngay sau đầu hệ thống.
- Chỉ thử một lần trong lượt (`contextSummarized`); lỗi tóm tắt (kể cả 429) bị bỏ qua, giữ nguyên ngữ cảnh cũ.

## 3) Nén mạnh khi nhà cung cấp báo tràn thật

Nếu model trả HTTP 400 kèm dấu hiệu context/token/too long: vòng lặp nén mạnh một lần — giữ đầu hệ thống cộng **8 tin cuối**, bỏ phần giữa — rồi thử lại (`overflowCompacted`). Đây là tầng cuối, có thể làm mất chi tiết giữa phiên, nên chỉ xảy ra khi đã tràn thật.

## Lệnh tay của người dùng trên phiên

- `/clear` (`POST /api/coding/sessions/<id>/clear`): ghi một `context_marker` kind `clear` — từ đó về sau các tin trước không còn gửi cho model nữa, nhưng lịch sử hiển thị vẫn giữ nguyên khi mở lại phiên.
- `/compact` (`POST /api/coding/sessions/<id>/compact`): tóm tắt toàn bộ phần chữ (user+assistant) từ mốc ngữ cảnh hiện tại tới nay bằng model của phiên, lưu thành sự kiện `context_summary`; các lượt sau chỉ gửi từ sau mốc tóm tắt cộng bản tóm tắt. Chưa có đủ 2 tin chữ thì trả ghi chú "Chưa có nhiều ngữ cảnh để tóm tắt".
- `/undo` và `/redo`: khôi phục/áp lại trạng thái file theo các snapshot chụp trước mỗi lượt sửa.
- `/fork`: nhân bản phiên để thử hướng khác mà không mất phiên gốc.

## Khuyến nghị thực tế

- Phiên dài nhiều nhiệm vụ rời nhau: `/compact` chủ động đầu lượt mới thay vì chờ tự nén.
- Muốn sạch hẳn một chủ đề: `/clear` rồi nêu lại bối cảnh cốt yếu trong nhiệm vụ đầu tiên.
- Đang giữa nhiệm vụ dở dang thì tránh cả hai: tự nén khi chạm 70% đã lo phần an toàn, mất mát thông tin ít hơn cắt tay.
