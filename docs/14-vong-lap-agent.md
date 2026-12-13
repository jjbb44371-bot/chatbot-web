# 14 — Vòng lặp agent (ReAct tự viết)

## Bản chất

Coding agent là một vòng lặp hành động tự viết trong `coding-agent/src/agent/loop.js` (`runAgent`): model "nghĩ" → gọi công cụ → cổng quyền xét duyệt → thực thi → quan sát kết quả → lặp lại, cho tới khi model trả lời cuối không kèm tool-call. Không dùng framework agent có sẵn (không LangChain/OpenHands); phần đáng xây nhất là *harness* quanh model: công cụ, quyền hạn, ngữ cảnh, kiểm chứng — như `coding-agent/README.md` mô tả.

## Giới hạn vòng và các phanh an toàn

- **Tối đa 20 vòng model** (`MAX_MODEL_ROUNDS`) trong một lượt nhiệm vụ.
- **Chống lặp vô hạn (doom loop):** chữ ký của cụm tool-call giống hệt lặp lại 3 lần liên tiếp thì vòng lặp dừng và báo rõ cho người dùng thay vì quay vô hạn.
- **Trả lời trống:** nếu model kết thúc mà không có chữ, vòng lặp nhắc tối đa 2 lần bằng một tin hệ thống yêu cầu trả lời ngay dựa trên ngữ cảnh đã có, không gọi thêm công cụ.
- **Model không hỗ trợ tools:** lỗi 400 ở vòng 0 → tắt tools và thử lại không công cụ; các vòng sau không tự làm vậy.
- **Hết vòng:** vòng lặp ép một lượt trả lời cuối không công cụ để người dùng luôn nhận được báo cáo, thay vì im lặng.

## Quan sát được và gián đoạn được

- Mọi bước đều phát sự kiện ra SSE/timeline: `tool.update` khi công cụ chạy, `tool.error` khi lỗi, thẻ duyệt khi cần phê duyệt, câu hỏi khi agent dùng công cụ `question`, và `goal.review` khi có mục tiêu (xem tài liệu 29).
- Người dùng dừng lượt bằng nút Dừng (abort) — các lần chờ duyệt/hỏi đều lắng nghe tín hiệu hủy và tự dọn.

## Bộ nhớ trong vòng lặp

Mỗi lượt làm việc nhận vào một mảng `messages` đã dựng sẵn ở tầng server: system prompt phía máy chủ (guardrail + ngữ cảnh workspace + chỉ dẫn profile), tóm tắt ngữ cảnh nếu có, các tin trước đó của phiên, và kết quả công cụ tích lũy dần trong lượt. Việc cắt gọn khi gửi cho model nằm ở [22-bung-goi-bo-nho-ngu-canh.md](22-bung-goi-bo-nho-ngu-canh.md).

## Subagent trong cùng khuôn

Công cụ `subagent` mở một lượt `runAgent` con độc lập: profile của con không vượt profile cha theo bậc explore < plan < build, con không có công cụ `question`/`memory`, và kết quả trả về cho cha chỉ là bản tóm tắt. Subagent con tự mở được subagent của nó tới độ sâu cho phép (mặc định 3 tầng dưới lượt chính, chỉnh bằng `CHATBOT_MAX_SUBAGENT_SPAWN_DEPTH`); nhiều việc con chạy song song theo `CHATBOT_MAX_CONCURRENT_SUBAGENTS` (mặc định 20). Trong agent team, thành viên không mở thêm teammate. Chi tiết quyền nằm ở tài liệu 16.
