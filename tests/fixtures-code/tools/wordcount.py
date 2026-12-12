"""Fixture: đếm từ trong file chữ. Từ khoá phân biệt duy nhất: basil-tempest-6629"""

from __future__ import annotations

import sys
from pathlib import Path

TOKEN = "basil-tempest-6629"


def count_words(text: str) -> dict:
    words = text.split()
    return {"words": len(words), "chars": len(text), "lines": text.count("\n") + (1 if text else 0)}


def main() -> int:
    if len(sys.argv) < 2:
        print(f"Cách dùng: python3 wordcount.py <file>  ({TOKEN})")
        return 2
    path = Path(sys.argv[1])
    result = count_words(path.read_text(encoding="utf-8"))
    print(f"{path}: {result['words']} từ, {result['chars']} ký tự, {result['lines']} dòng [{TOKEN}]")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
