"""Test cho python-reporter: chạy bằng python3 -m unittest -v test_sample (trong thư mục này)."""

import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

from csv_loader import first_numeric_column, load_csv, parse_number  # noqa: E402
from exporter import to_markdown, to_text  # noqa: E402
from stats import group_sum, summarize, top_n  # noqa: E402
from tool import build_report  # noqa: E402

CSV_TEXT = """name,category,amount,quantity
Alpha,phu kien,100,1
Beta,man hinh,300,2
Gamma,phu kien,200,3
"""


class ReporterTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.csv_path = Path(self.tmp.name) / "data.csv"
        self.csv_path.write_text(CSV_TEXT, encoding="utf-8")
        self.rows = load_csv(self.csv_path)

    def tearDown(self):
        self.tmp.cleanup()

    def test_load_csv_strips_and_skips_blank(self):
        self.assertEqual(len(self.rows), 3)
        self.assertEqual(self.rows[0]["name"], "Alpha")
        with self.assertRaises(FileNotFoundError):
            load_csv(Path(self.tmp.name) / "khong-ton-tai.csv")

    def test_parse_number(self):
        self.assertEqual(parse_number("1,250"), 1250)
        self.assertEqual(parse_number("2.5"), 2.5)
        self.assertIsNone(parse_number("abc"))
        self.assertIsNone(parse_number(""))

    def test_numeric_column_prefers_amount(self):
        self.assertEqual(first_numeric_column(self.rows), "amount")

    def test_summarize_and_group(self):
        summary = summarize(self.rows, "amount")
        self.assertEqual(summary["count"], 3)
        self.assertEqual(summary["sum"], 600)
        self.assertEqual(summary["average"], 200.0)
        self.assertEqual(summary["min"], 100)
        self.assertEqual(summary["max"], 300)

        groups = group_sum(self.rows, "category", "amount")
        self.assertEqual(groups[0]["group"], "man hinh")
        self.assertEqual(groups[1]["sum"], 300)

    def test_top_n_and_renderers(self):
        top = top_n(self.rows, "amount", 1)
        self.assertEqual(top[0]["name"], "Beta")

        report = build_report(self.rows, "data.csv", group_key="category", top=2)
        self.assertIn("Báo cáo", to_text(report))
        markdown = to_markdown(report)
        self.assertIn("| Tổng | 600 |", markdown)
        self.assertIn("## Tổng theo category", markdown)

    def test_tool_end_to_end_on_sample(self):
        result = subprocess.run(
            [sys.executable, str(HERE / "tool.py"), str(HERE / "sample.csv"),
             "--format", "markdown"],
            capture_output=True, text=True, timeout=30,
        )
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("# Báo cáo", result.stdout)
        self.assertIn("phu kien", result.stdout)


if __name__ == "__main__":
    unittest.main()
