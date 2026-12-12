# Ví dụ python-tool

Công cụ dòng lệnh Python nhỏ bằng **thư viện chuẩn** (không cần cài thêm gì): đếm từ trong một file văn bản.

Lưu ý: dự án chính (`chatbot-web`) không dùng Python — thư mục này chỉ là ví dụ mẫu độc lập nằm trong `examples/`, không phải một phần của máy chủ Node.

## Cấu trúc

- `tool.py` — chương trình chính: đọc file UTF-8, đếm từ bằng `collections.Counter` + regex, in tổng số từ và (nếu có `--word`) số lần của một từ.
- `test_tool.py` — test bằng `unittest` thư viện chuẩn cho hàm `count_words`.
- `sample.txt` — dữ liệu mẫu để chạy thử ngay.

## Chạy thử

```bash
cd examples/python-tool
python3 tool.py --help
python3 tool.py sample.txt --word "máy"
```

Mong đợi ở lệnh thứ hai: tổng số từ 26, số từ khác nhau 21, từ 'máy' xuất hiện 3 lần.

## Chạy test

```bash
python3 -m unittest test_tool -v
```

Mong đợi: 3 test PASS (đếm lặp không phân biệt hoa thường, văn bản rỗng, dấu câu bị bỏ qua).

## Học được gì

Mẫu tách hàm thuần `count_words(text)` khỏi phần CLI giúp test logic đếm mà không cần chạy chương trình dòng lệnh — cùng ý tưởng tách logic khỏi I/O như ví dụ `node-api`.
