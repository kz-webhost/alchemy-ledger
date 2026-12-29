import json
from pathlib import Path
import unittest
import refresh_flasks as prices
from unittest.mock import patch
import auction_sources as sources


class RefreshTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.data = json.loads(Path("data.json").read_text())

    def test_targets_and_snapshot_probe(self):
        items, products, parts = prices.targets(self.data)
        self.assertEqual((len(products), len(parts)), (9, 12))
        self.assertIn(18256, parts)

    def test_batch_sources_and_fallback(self):
        self.assertEqual(sources.combine({1: {'t': 300, 'qty': 2}}, {1: {'t': 340, 'qty': 0}}),
                         {1: {'t': 300, 'qty': 2}})
        with patch.object(sources, 'fetch', side_effect=OSError), patch('builtins.print'):
            self.assertEqual(sources.collect({1}, {1: {'t': 300, 'qty': 2}}), {1: {'t': 300, 'qty': 2}})
            with self.assertRaises(RuntimeError):
                sources.collect({1}, {})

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

        self.assertEqual(prices.merge(sample, {1: {'t': 170, 'min': 500, 'qty': 3}}), 0)
        self.assertEqual(prices.merge(sample, {1: {'t': 3680, 'min': 500, 'qty': 3}}), 1)

    def test_omissions_wrong_market_and_stale_data(self):
        raw = {'as_of': '1970-01-01T01:00:00Z', 'house': {'house_id': 113, 'region': 'kr',
               'house_type': 'real', 'ruleset_id': 2}, 'rows': []}
        with patch.object(sources, 'fetch', return_value=raw):
            self.assertEqual(sources.forever({1}, 3601), {})
            with self.assertRaises(ValueError):
                sources.forever({1}, 20000)
            raw['house']['house_id'] = 110
            with self.assertRaises(ValueError):
                sources.forever({1}, 3601)

    def test_only_explicit_null_means_no_listing(self):
        data = {'scope': 'pvp-horde', 'unknown_ids': [], 'items': [
            {'id': 1, 'current': {'updated_at': '1970-01-01T01:00:00Z', 'min': '550', 'quantity': 4}},
            {'id': 2, 'current': None}]}
        raw = {'data': data, 'meta': {'region': 'kr', 'version': 'forever'}}
        with patch.object(sources, 'fetch', side_effect=[{'key': 'test'}, raw] * 2):
            self.assertEqual(sources.azeroth({1, 2}, 3601)[2], {'t': 3600, 'min': 0, 'qty': 0})
            self.assertEqual(set(sources.azeroth({1, 2, 3}, 3601)), {1})


if __name__ == "__main__":
    unittest.main()
