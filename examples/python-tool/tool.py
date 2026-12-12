#!/usr/bin/env python3
"""Công cụ dòng lệnh mẫu bằng Python thư viện chuẩn.

Đếm từ trong một file văn bản và in ra số từ, số lần xuất hiện của từ
được chỉ định. Chạy thử:
    python3 tool.py --help
    python3 tool.py README.md --word "test"
"""
import argparse
import collections
import re
import sys


def count_words(text):
    """Đếm số lần xuất hiện của từng từ (đã về chữ thường)."""
    words = re.findall(r"[A-Za-zÀ-ỹ0-9']+", text.lower())
    return collections.Counter(words)


def main(argv=None):
    parser = argparse.ArgumentParser(description="Đếm từ trong file văn bản (ví dụ mẫu, chỉ dùng thư viện chuẩn).")
    parser.add_argument("path", help="Đường dẫn file văn bản cần đếm")
    parser.add_argument("--word", default="", help="Từ cụ thể cần đếm số lần xuất hiện")
    args = parser.parse_args(argv)

    try:
        with open(args.path, encoding="utf-8") as fh:
            text = fh.read()
    except OSError as exc:
        print(f"Không đọc được file: {exc}", file=sys.stderr)
        return 2

    counter = count_words(text)
    print(f"Tổng số từ: {sum(counter.values())}")
    print(f"Số từ khác nhau: {len(counter)}")
    if args.word:
        print(f"Từ '{args.word.lower()}': {counter.get(args.word.lower(), 0)} lần")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
