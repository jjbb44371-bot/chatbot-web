"""Tính thống kê tổng hợp trên danh sách dòng CSV (đã chuẩn hoá ở csv_loader)."""

from __future__ import annotations

from csv_loader import parse_number


def summarize(rows, value_key):
    """Tổng/mean/min/max của một cột số trên toàn bộ dòng."""
    values = []
    for row in rows:
        number = parse_number(row.get(value_key))
        if number is not None:
            values.append(number)
    if not values:
        return {"count": 0, "sum": 0, "average": 0, "min": None, "max": None}
    total = sum(values)
    return {
        "count": len(values),
        "sum": total,
        "average": round(total / len(values), 2),
        "min": min(values),
        "max": max(values),
    }


def group_sum(rows, group_key, value_key):
    """Tổng cột số theo từng giá trị của cột nhóm, sắp xếp giảm dần theo tổng."""
    totals = {}
    counts = {}
    for row in rows:
        group = str(row.get(group_key, "")).strip() or "(trống)"
        number = parse_number(row.get(value_key)) or 0
        totals[group] = totals.get(group, 0) + number
        counts[group] = counts.get(group, 0) + 1
    grouped = [
        {"group": g, "sum": totals[g], "count": counts[g]}
        for g in totals
    ]
    grouped.sort(key=lambda item: (-item["sum"], item["group"]))
    return grouped


def top_n(rows, value_key, n=5):
    """N dòng có giá trị cột số lớn nhất."""
    def sort_key(row):
        return parse_number(row.get(value_key)) or 0

    return sorted(rows, key=sort_key, reverse=True)[:n]
