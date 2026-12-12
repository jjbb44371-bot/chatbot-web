"""Xuất báo cáo thống kê ra văn bản thuần, Markdown hoặc JSON."""

from __future__ import annotations

import json


def format_number(value):
    if value is None:
        return "-"
    if isinstance(value, float) and value.is_integer():
        value = int(value)
    if isinstance(value, int):
        return f"{value:,}".replace(",", ".")
    return str(value)


def to_text(report):
    lines = [
        f"Báo cáo: {report['title']}",
        f"File nguồn: {report['source']} | Số dòng: {report['row_count']}",
        f"Cột giá trị: {report['value_key']}",
        "",
        "Tổng hợp:",
        f"  - Số bản ghi có giá trị: {report['summary']['count']}",
        f"  - Tổng: {format_number(report['summary']['sum'])}",
        f"  - Trung bình: {format_number(report['summary']['average'])}",
        f"  - Nhỏ nhất: {format_number(report['summary']['min'])}",
        f"  - Lớn nhất: {format_number(report['summary']['max'])}",
    ]
    if report.get("groups"):
        lines += ["", f"Tổng theo {report['group_key']}:"]
        for item in report["groups"]:
            lines.append(f"  - {item['group']}: {format_number(item['sum'])} ({item['count']} dòng)")
    if report.get("top"):
        lines += ["", "Top dòng lớn nhất:"]
        for row in report["top"]:
            label = row.get("name") or row.get(report["group_key"]) or "?"
            lines.append(f"  - {label}: {format_number(row.get(report['value_key']))}")
    return "\n".join(lines)


def to_markdown(report):
    s = report["summary"]
    lines = [
        f"# Báo cáo: {report['title']}",
        "",
        f"- File nguồn: `{report['source']}`",
        f"- Số dòng: {report['row_count']}",
        f"- Cột giá trị: `{report['value_key']}`",
        "",
        "| Chỉ số | Giá trị |",
        "| --- | --- |",
        f"| Số bản ghi có giá trị | {s['count']} |",
        f"| Tổng | {format_number(s['sum'])} |",
        f"| Trung bình | {format_number(s['average'])} |",
        f"| Nhỏ nhất | {format_number(s['min'])} |",
        f"| Lớn nhất | {format_number(s['max'])} |",
    ]
    if report.get("groups"):
        lines += ["", f"## Tổng theo {report['group_key']}", "",
                  "| Nhóm | Tổng | Số dòng |", "| --- | --- | --- |"]
        for item in report["groups"]:
            lines.append(f"| {item['group']} | {format_number(item['sum'])} | {item['count']} |")
    return "\n".join(lines)


def to_json_text(report):
    return json.dumps(report, ensure_ascii=False, indent=2, default=str)
