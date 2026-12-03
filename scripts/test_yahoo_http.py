from datetime import datetime, timedelta, timezone
from unittest import TestCase

from backend.yahoo_probe import quote_from_metadata, quote_is_fresh


class YahooHttpTests(TestCase):
    def test_yfinance_timestamp_and_volume(self):
        stamp = datetime(2026, 11, 9, 15, 0, tzinfo=timezone.utc)
        metadata = {"symbol": "AAPL", "regularMarketTime": stamp,
                    "regularMarketPrice": 200.50, "regularMarketVolume": 250}
        quote = quote_from_metadata("AAPL", metadata)
        self.assertEqual(quote, {"id": "AAPL", "time": int(stamp.timestamp()) * 1000,
                                 "price": 200.50, "transport": "http", "day_volume": 250})
        self.assertTrue(quote_is_fresh(quote, stamp + timedelta(seconds=120)))
        self.assertFalse(quote_is_fresh(quote, stamp + timedelta(seconds=121)))
        self.assertFalse(quote_is_fresh(quote, stamp - timedelta(seconds=1)))

    def test_missing_volume_and_invalid_price(self):
        metadata = {"symbol": "AAPL", "regularMarketTime": 1794236400, "regularMarketPrice": 200}
        self.assertNotIn("day_volume", quote_from_metadata("AAPL", metadata))
        with self.assertRaises(ValueError):
            quote_from_metadata("AAPL", {**metadata, "regularMarketPrice": float("nan")})
