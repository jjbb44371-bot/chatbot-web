#!/usr/bin/env python3
"""tool.py — Báo cáo thống kê từ file CSV mẫu bằng thư viện chuẩn.

Cách dùng:
  python3 tool.py                                # đọc sample.csv cùng thư mục
  python3 tool.py data.csv --group category --value amount
  python3 tool.py --format markdown --output report.md
  python3 tool.py --format json
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

from csv_loader import first_numeric_column, load_csv
from exporter import to_json_text, to_markdown, to_text
from stats import group_sum, summarize, top_n

HERE = Path(__file__).resolve().parent


def build_report(rows, source, *, value_key=None, group_key=None, top=5):
    """Gom thống kê thành dict dùng chung cho mọi định dạng xuất."""
    resolved_value = value_key or first_numeric_column(rows)
    if not resolved_value:
        raise ValueError("Không suy luận được cột số nào trong file CSV; hãy chỉ định --value.")
    report = {
        "title": "Thống kê CSV",
        "source": str(source),
        "row_count": len(rows),
        "value_key": resolved_value,
        "summary": summarize(rows, resolved_value),
        "groups": group_sum(rows, group_key, resolved_value) if group_key else [],
        "group_key": group_key,
        "top": top_n(rows, resolved_value, top) if top else [],
    }
    return report


def main(argv=None):
    parser = argparse.ArgumentParser(description="Báo cáo thống kê từ file CSV.")
    parser.add_argument("csv", nargs="?", default=str(HERE / "sample.csv"),
                        help="Đường dẫn file CSV (mặc định: sample.csv cùng thư mục script)")
    parser.add_argument("--group", default="category", help="Cột để gom tổng (mặc định: category)")
    parser.add_argument("--value", default=None, help="Cột số để thống kê (mặc định: tự suy luận, ưu tiên amount)")
    parser.add_argument("--top", type=int, default=5, help="Số dòng lớn nhất đưa vào mục Top (mặc định: 5)")
    parser.add_argument("--format", choices=("text", "markdown", "json"), default="text")
    parser.add_argument("--output", default=None, help="Ghi ra file thay vì in ra màn hình")
    args = parser.parse_args(argv)

    rows = load_csv(args.csv)
    group_key = args.group if args.group and rows and args.group in rows[0] else None
    report = build_report(rows, args.csv, value_key=args.value, group_key=group_key, top=args.top)

    rendered = {
        "text": to_text,
        "markdown": to_markdown,
        "json": to_json_text,
    }[args.format](report)

    if args.output:
        Path(args.output).write_text(rendered + "\n", encoding="utf-8")
        print(f"Đã ghi báo cáo vào {args.output}")
    else:
        print(rendered)
    return 0


if __name__ == "__main__":
    sys.exit(main())
