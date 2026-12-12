# Bảng đo hiệu năng mẫu

| Vòng đo | Việc đã làm | Số đo trước | Số đo sau cùng điều kiện | Kết luận |
|---|---|---|---|---|
| 0 | Nền: tác vụ gốc | ... | ... | Mốc tham chiếu |
| 1 | Sửa/giả thuyết đầu tiên | ... | ... | Cải thiện rõ / không đổi / tệ hơn |

Quy tắc dùng bảng:

- Mỗi vòng chỉ đổi đúng một nguyên nhân nghi ngờ; số đo trước ở vòng sau phải là số đo sau của vòng trước.
- Đo ít nhất 3 lần và lấy trung vị cho việc bị nhiễu bởi mạng/cache; ghi kèm kích thước dữ liệu và máy/môi trường đo.
- Vòng không đổi số đo thì gạch bỏ giả thuyết đó trong bảng thay vì chồng tiếp tối ưu mới.
