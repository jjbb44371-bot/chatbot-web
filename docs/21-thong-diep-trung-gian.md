# 21 — Thông điệp trung gian (commentary) trong lúc agent làm

## Hai nguồn câu chữ người dùng thấy giữa lượt

Trong vòng lặp agent (`coding-agent/src/agent/loop.js`), khi model gọi công cụ ở một vòng, model thường viết kèm một đoạn chữ ngắn trước lời gọi. Vòng lặp xử lý đoạn chữ đó thành thông điệp trung gian:

1. **Model tự viết kèm:** nếu có chữ, đoạn chữ được phát ra **và lưu vào phiên** (`emit({type:"text.delta", persist:true})`) — mở lại phiên sau này vẫn thấy câu cập nhật đó xen giữa các bước công cụ, như các phần text/tool xen kẽ của một phiên chuẩn.
2. **Model không viết chữ:** vòng lặp tự nói một câu ngắn mô tả thao tác sắp làm (`narrationForToolCalls`, ví dụ "Tôi sẽ mở trang bằng trình duyệt: ...") — câu này **không lưu** vào phiên, chỉ để người dùng không nhìn màn hình trống trong lúc chờ.

Ngoài ra còn các thông điệp hệ thống ngắn: khi tự nén ngữ cảnh ("Ngữ cảnh sắp đầy — mình đã nén phần cũ..."), khi doom-loop dừng, và các thẻ duyệt/câu hỏi là kênh tường minh thay cho lời văn.

## Vì sao phải có lớp này

Một lượt agent có thể gồm nhiều vòng gọi model và công cụ kéo dài hàng chục giây tới vài phút. Không có thông điệp trung gian, người dùng chỉ thấy im lặng rồi một câu trả lời cuối — không biết agent đang đọc file nào, chạy lệnh gì, hay có đang lặp lại vô hạn. Thông điệp trung gian biến tiến trình thành thứ quan sát được, đúng nguyên tắc "mọi lời gọi công cụ đều quan sát được ngay khi xảy ra" của dự án.

## Người dùng đọc timeline thế nào

- Đoạn chữ của AI xen giữa các khối công cụ = câu cập nhật do model viết, đã lưu.
- Khối "công cụ X: đang chạy/hoàn tất" kèm tóm tắt tham số (`summarizeArgs`) cho biết chính xác thao tác nào.
- Thẻ duyệt xuất hiện khi cổng quyền cần quyết định — đây là điểm dừng thật của lượt, không phải chữ chạy qua.
- Nút Dừng luôn hủy được lượt kể cả khi agent đang chờ duyệt lâu.

## Giới hạn thật

- Thông điệp tự sinh ở nhánh model không viết chữ chỉ mô tả tên thao tác và tham số chính, không suy đoán ý đồ sâu — đừng đọc nó như kết luận.
- Đoạn chữ model viết kèm bị bóc các thẻ markup công cụ còn sót (`stripToolMarkup`) trước khi lưu, nên thỉnh thoảng câu cập nhật có thể cụt ý nếu model viết lẫn cú pháp gọi công cụ.
- Thông điệp trung gian không phải báo cáo cuối: kết luận chính thức chỉ ở tin trả lời cuối cùng của lượt (kèm file đã đổi và kết quả kiểm tra nếu là nhiệm vụ build).
