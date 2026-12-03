from datetime import datetime, timedelta, timezone
from unittest import TestCase
from unittest.mock import patch
from contextlib import redirect_stdout
from io import StringIO
import asyncio
import json

from backend.yahoo_probe import quote_from_metadata, quote_is_fresh


class YahooHttpTests(TestCase):
    def test_live_intraday_scope_uses_latest_observed_regular_session(self):
        from backend.candles import Minute
        from backend.timeframes import live_trading_sessions, roll_up

        minutes = [Minute({"timestamp": stamp, "open": price, "high": price, "low": price,
                           "close": price, "volume": None}, True)
                   for stamp, price in [("2026-11-09T15:00:00Z", 100),
                                        ("2026-11-10T15:00:00Z", 200),
                                        ("2026-11-11T12:00:00Z", 999)]]
        cutoff = datetime(2026, 11, 11, 13, tzinfo=timezone.utc)
        intraday = roll_up(minutes, "1m", live_trading_sessions(minutes, "1m"), as_of=cutoff)
        daily = roll_up(minutes, "1d", live_trading_sessions(minutes, "1d"), as_of=cutoff)
        self.assertEqual([bar.candle["close"] for bar in intraday], [200])
        self.assertEqual([bar.candle["close"] for bar in daily], [100, 200])

    def test_websocket_subscription_normalizes_fresh_quotes_and_skips_stale(self):
        from backend.live_feed import subscribe_worker

        class Socket:
            async def __aenter__(self):
                return self

            async def __aexit__(self, *args):
                pass

            async def subscribe(self, symbol):
                assert symbol == "AAPL"

            async def listen(self, receive):
                ms = int(datetime.now(timezone.utc).timestamp() * 1000)
                for ticker, time, price in [("MSFT", ms, 99), ("AAPL", ms, 0),
                                            ("AAPL", ms - 180_000, 99), ("AAPL", ms, 100)]:
                    receive({"id": ticker, "time": str(time), "price": price})

        output = StringIO()
        with patch("yfinance.AsyncWebSocket", return_value=Socket()), redirect_stdout(output):
            asyncio.run(subscribe_worker())
        events = [json.loads(line) for line in output.getvalue().splitlines()]
        self.assertEqual([event["type"] for event in events], ["subscribed", "stale", "quote"])
        self.assertIsInstance(events[-1]["source"]["time"], int)
        self.assertEqual(events[-1]["source"]["transport"], "websocket")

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
