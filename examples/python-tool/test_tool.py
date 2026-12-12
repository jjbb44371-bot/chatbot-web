"""Test cho tool.py bằng unittest thư viện chuẩn. Chạy: python3 -m unittest test_tool -v"""
import unittest

from tool import count_words


class TestCountWords(unittest.TestCase):
    def test_counts_repeated_word_case_insensitive(self):
        counts = count_words("Máy chủ máy Chủ chạy")
        self.assertEqual(counts["máy"], 2)
        self.assertEqual(counts["chủ"], 2)
        self.assertEqual(counts["chạy"], 1)

    def test_empty_text(self):
        self.assertEqual(count_words(""), {})

    def test_punctuation_is_ignored(self):
        counts = count_words("xin chào, chào bạn!")
        self.assertEqual(counts["chào"], 2)


if __name__ == "__main__":
    unittest.main()
