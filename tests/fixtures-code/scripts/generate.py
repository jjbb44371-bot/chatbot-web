"""Fixture: sinh dữ liệu mẫu. Từ khoá phân biệt duy nhất: emerald-cinder-6631
fixtureCommonMarker — mẫu dùng chung để test grep nhiều kết quả.
"""

from __future__ import annotations

import json
import random
from pathlib import Path

FIXTURE_TOKEN = "emerald-cinder-6631"
fixtureCommonMarker = "generate"


def make_rows(count: int, seed: int = 42) -> list[dict]:
    rng = random.Random(seed)
    categories = ["phu-kien", "linh-kien", "man-hinh"]
    return [
        {
            "id": i + 1,
            "name": f"Item {i + 1}",
            "category": rng.choice(categories),
            "price": rng.randint(100, 5000),
            "token": FIXTURE_TOKEN,
        }
        for i in range(count)
    ]


def main() -> int:
    out = Path(__file__).resolve().parent.parent / "data-sample" / "generated.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(make_rows(5), ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Đã sinh {out} ({fixtureCommonMarker})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
