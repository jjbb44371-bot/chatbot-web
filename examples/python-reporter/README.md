# python-reporter — script Python đọc CSV và xuất báo cáo

Đọc file CSV bằng thư viện chuẩn (`csv`), tính tổng/trung bình/min/max,
gom tổng theo nhóm, xuất văn bản / Markdown / JSON. Không cần thư viện ngoài.

## Chạy

```bash
cd examples/python-reporter
python3 tool.py                                  # báo cáo từ sample.csv
python3 tool.py --format markdown --output report.md
python3 tool.py duong-dan-file.csv --group region --value amount --top 3
python3 tool.py --format json
```

## Test

```bash
python3 -m unittest -v test_sample
python3 -m py_compile tool.py csv_loader.py stats.py exporter.py test_sample.py
```

## Cấu trúc

- `tool.py` — điểm vào CLI (argparse), dựng báo cáo và chọn định dạng xuất.
- `csv_loader.py` — đọc CSV, chuẩn hoá giá trị, suy luận cột số.
- `stats.py` — `summarize`, `group_sum`, `top_n`.
- `exporter.py` — render văn bản thuần / Markdown / JSON.
- `sample.csv` — dữ liệu mẫu 12 dòng bán hàng.
- `test_sample.py` — test bằng `unittest`, chạy cả `tool.py` đầu-cuối qua subprocess.
