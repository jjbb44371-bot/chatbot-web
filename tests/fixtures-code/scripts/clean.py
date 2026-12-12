"""Fixture: dọn thư mục tạm. Từ khoá phân biệt duy nhất: rustic-quiver-8154"""

from __future__ import annotations

import argparse
from pathlib import Path

TOKEN = "rustic-quiver-8154"
TEMP_SUFFIXES = {".tmp", ".temp", ".bak"}


def find_temp_files(root: Path) -> list[Path]:
    return [
        p for p in root.rglob("*")
        if p.is_file() and p.suffix in TEMP_SUFFIXES
    ]


def main() -> int:
    parser = argparse.ArgumentParser(description="Dọn file tạm trong thư mục mẫu (chỉ liệt kê nếu không có --apply).")
    parser.add_argument("root", nargs="?", default=".")
    parser.add_argument("--apply", action="store_true", help="Xoá thật, mặc định chỉ in danh sách")
    args = parser.parse_args()

    root = Path(args.root)
    targets = find_temp_files(root) if root.is_dir() else []
    for path in targets:
        print(f"{TOKEN}: {'XOÁ' if args.apply else 'SẼ XOÁ'} {path}")
        if args.apply:
            path.unlink()
    print(f"Tìm thấy {len(targets)} file tạm.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
