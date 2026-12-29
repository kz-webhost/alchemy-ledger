import json
from pathlib import Path
import unittest
import refresh_flasks as prices


class RefreshTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.data = json.loads(Path("data.json").read_text())

    def test_targets_and_snapshot_probe(self):
        items, products, parts = prices.targets(self.data)
        self.assertEqual((len(products), len(parts)), (9, 12))
        stamp = min(items[i]["history"][-1]["t"] for i in products | parts)
        calls = []

        def search(query):
            calls.append(query)
            return stamp, {"rows": [], "total": 0}

        self.assertEqual(prices.collect(self.data, search), {})
        self.assertEqual(calls, ["영약"])

    def test_scope_validation_and_timestamp_deduplication(self):
        sample = {"market": "KR 호드 PvP", "items": [
            {"id": 1, "name": "가상 영약", "recipe": {"prof": "alchemy", "parts": [{"id": 2}]}, "history": []},
            {"id": 2, "name": "재료", "history": []},
            {"id": 3, "name": "조제법: 가상 영약", "history": []},
        ]}
        raw = '{"1":{"t":80,"min":500,"qty":3},"2":{"t":80,"qty":0}}'
        quotes = prices.local_quotes(raw, 100)
        self.assertEqual(prices.merge(sample, quotes), 2)
        self.assertEqual(prices.merge(sample, quotes), 0)
        with self.assertRaises(ValueError):
            prices.merge(sample, {3: quotes[1]})
        with self.assertRaises(ValueError):
            prices.local_quotes('{"1":{"t":80,"qty":0,"owner":1}}', 100)
        self.assertEqual(sample["items"][2]["history"], [])

    def test_partial_page_does_not_erase_prices(self):
        self.assertEqual(prices.collect(self.data, lambda q: (2**31, {"rows": [], "total": 21})), {})


if __name__ == "__main__":
    unittest.main()
