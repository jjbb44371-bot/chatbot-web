# 29 — Lịch hẹn nhắc việc (/schedule) và mục tiêu (/goal)

## Lịch hẹn: hẹn trước, tới giờ agent tự làm trong một phiên riêng

Lệnh `/schedule` đặt hẹn chạy một nhiệm vụ vào thời điểm chỉ định, lưu trong bảng `schedules` của `coding-agent/data/coding.db` và được bộ hẹn giờ trong tiến trình server (in-process scheduler) quét tới hạn. Cú pháp từ giao diện:

```
/schedule add 5m <nội dung>          hẹn sau 5 phút
/schedule add 14:30 <nội dung>       hẹn vào 14:30
/schedule list                       liệt kê hẹn của tài khoản
/schedule pause <id-ngắn>            tạm dừng
/schedule resume <id-ngắn>           chạy lại
/schedule delete <id-ngắn>           xóa hẹn
```

Route tương ứng: `GET/POST /api/coding/schedules`, `POST /api/coding/schedules/<id>/pause|resume|delete` (id ngắn được nhận diện theo tiền tố, tối đa báo khi mơ hồ). Mỗi hẹn lưu kèm workspace, profile, mode, model tại thời điểm đặt và chạy với đúng các giá trị đó; hẹn tới hạn mở một phiên làm việc của tài khoản sở hữu, gắn prompt đã hẹn, và phát kết quả vào đúng phiên đó.

Giới hạn thật: việc phát kết quả hiện chỉ trong phiên (in-session), không gửi ra nền tảng nhắn tin ngoài; server tắt thì hẹn chưa tới hạn vẫn lưu trong DB và chạy bù khi bật lại nếu đã quá hạn — nên hẹn quan trọng vẫn cần server đang chạy ở thời điểm tới hạn.

## Mục tiêu: agent tự rà soát tới khi đạt

Lệnh `/goal` đặt một mục tiêu phải-đạt cho phiên hiện tại:

```
/goal <mục tiêu cần đạt>
/goal pause | resume | clear
```

Ví dụ giao diện gợi ý: "Toàn bộ test xanh và không còn cảnh báo lint." Khi có mục tiêu, mỗi khi agent định kết thúc bằng câu trả lời cuối, vòng lặp gọi một lượt rà soát mục tiêu riêng (`reviewGoal`): model đối chiếu mục tiêu với báo cáo cuối và trả verdict `achieved` hoặc `not_yet` kèm lý do phần còn thiếu. Chưa đạt thì phần thiếu được đưa trở lại thành một tin user để agent làm tiếp đúng phần đó (không lặp phần đã đạt), tối đa số lần rà soát cho phép (`MAX_GOAL_ATTEMPTS`); sự kiện `goal.review` được phát ra timeline kèm attempt để người dùng thấy tiến độ. Hết số lần mà vẫn chưa đạt, lượt kết thúc với ghi chú mục tiêu vẫn giữ cho các lượt sau — không giả vờ đã đạt.

Route: `POST /api/coding/sessions/<id>/goal` với `{action: "set"|"pause"|"resume"|"clear", goal}`. Mục tiêu gắn với phiên, không lan sang phiên khác, và lịch hẹn có thể mang mục tiêu theo prompt của nó nếu đặt từ phiên đang có goal.

## Chọn dùng cái nào

- Việc đúng một thời điểm (nhắc chạy kiểm tra mỗi sáng, tổng hợp cuối ngày): `/schedule`.
- Việc dài cần tiêu chí đạt rõ ràng (test xanh, hết lỗi lint): `/goal` — nhưng hãy viết tiêu chí kiểm chứng được, vì reviewer chỉ đối chiếu được những gì báo cáo cuối nêu kèm bằng chứng (file đã đổi, kết quả kiểm tra).
