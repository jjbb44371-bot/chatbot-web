"""Đọc CSV bằng thư viện chuẩn: chuẩn hoá header, bỏ dòng trống, suy luận cột số."""

from __future__ import annotations

import csv
from pathlib import Path


def parse_number(raw):
    """Chuyển chuỗi thành int/float nếu được, ngược lại trả None."""
    if raw is None:
        return None
    text = str(raw).strip().replace(",", "")
    if not text:
        return None
    try:
        return int(text)
    except ValueError:
        pass
    try:
        return float(text)
    except ValueError:
        return None


def load_csv(path):
    """Đọc file CSV, trả danh sách dict với giá trị đã strip khoảng trắng."""
    p = Path(path)
    if not p.is_file():
        raise FileNotFoundError(f"Không tìm thấy file CSV: {p}")
    rows = []
    with p.open(newline="", encoding="utf-8-sig") as fh:
        reader = csv.DictReader(fh)
        if not reader.fieldnames:
            raise ValueError(f"File CSV không có dòng header: {p}")
        fieldnames = [name.strip() for name in reader.fieldnames if name and name.strip()]
        for raw_row in reader:
            row = {}
            for key in fieldnames:
                value = raw_row.get(key)
                row[key] = value.strip() if isinstance(value, str) else value
            if all(v in (None, "") for v in row.values()):
                continue
            rows.append(row)
    return rows


def numeric_columns(rows):
    """Suy luận các cột mà mọi giá trị đều chuyển được thành số."""
    if not rows:
        return []
    result = []
    for key in rows[0]:
        values = [parse_number(r.get(key)) for r in rows]
        if values and all(v is not None for v in values):
            result.append(key)
    return result


def first_numeric_column(rows, preferred=("amount", "value", "quantity", "price")):
    cols = numeric_columns(rows)
    for name in preferred:
        if name in cols:
            return name
    return cols[0] if cols else None
