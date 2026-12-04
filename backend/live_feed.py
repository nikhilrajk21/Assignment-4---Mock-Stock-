"""Record live Yahoo quotes and publish Nasdaq-session candle snapshots."""

import asyncio
from dataclasses import dataclass, field
from datetime import datetime, timezone
import json
import logging
import math
import os
from pathlib import Path
import subprocess
import sys
from collections.abc import Callable

from backend.candles import aggregate_minutes
from backend.observations import DEFAULT_DATABASE, ObservationStore
from backend.timeframes import live_trading_sessions, roll_up, trading_sessions
from backend.yahoo_probe import quote_is_fresh, read_quote

SYMBOL = "AAPL"
SOURCE = "Yahoo Finance"
POLL_INTERVAL = 30
WORKER_TIMEOUT = 60
WEBSOCKET_TRANSPORT = "websocket"
HTTP_TRANSPORT = "http"
LOGGER = logging.getLogger(__name__)


@dataclass
class LiveFeed:
    store: ObservationStore
    transport: str = WEBSOCKET_TRANSPORT
    status: str = "disabled"
    started: datetime = field(default_factory=lambda: datetime.now(timezone.utc))
    source_time_ms: int | None = None
    on_recorded: Callable[[], None] | None = None

    @classmethod
    def from_environment(cls) -> "LiveFeed":
        path = os.environ.get("IST402_OBSERVATIONS_DB")
        transport = os.environ.get("IST402_YAHOO_TRANSPORT", WEBSOCKET_TRANSPORT).lower()
        if transport not in {WEBSOCKET_TRANSPORT, HTTP_TRANSPORT}:
            raise ValueError("IST402_YAHOO_TRANSPORT must be websocket or http")
        return cls(ObservationStore(Path(path) if path else DEFAULT_DATABASE), transport=transport)

    def fresh_websocket(self) -> bool:
        return (self.transport == WEBSOCKET_TRANSPORT and self.status == "connected"
                and self.source_time_ms is not None
                and quote_is_fresh({"time": self.source_time_ms}, datetime.now(timezone.utc)))

    def snapshot(self, symbol: str, timeframe: str) -> dict:
        cutoff = datetime.now(timezone.utc)
        observations = self.store.for_symbol(symbol)
        sample_mode = self.status == "disabled"
        if sample_mode and os.getenv("IST402_TEST_MARKET_DATA") != "1":
            observations = []
        elif not sample_mode:
            observations = [row for row in observations if row.received_at >= self.started
                            and row.source.get("transport") == self.transport]
        minutes = aggregate_minutes(observations, as_of=cutoff)
        sessions = trading_sessions(minutes) if sample_mode else live_trading_sessions(minutes, timeframe)
        rollups = roll_up(minutes, timeframe, sessions, as_of=cutoff)
        return {
            "sample_mode": sample_mode,
            "symbol": symbol,
            "timeframe": timeframe,
            "source": SOURCE,
            "upstream_transport": self.transport,
            "feed_status": self.status,
            "source_time_ms": max(
                (row.source_time_ms for row in observations if row.received_at <= cutoff),
                default=None,
            ),
            "candles": [row.candle for row in rollups],
            "coverage": [
                {
                    "timestamp": row.candle["timestamp"],
                    "complete": row.complete,
                    "covered_minutes": row.covered_minutes,
                    "expected_minutes": row.expected_minutes,
                }
                for row in rollups
            ],
        }

    async def run(self) -> None:
        """Keep one isolated Yahoo worker and back off on disconnect."""
        delay = POLL_INTERVAL
        while True:
            try:
                await self._consume_worker()
            except (TimeoutError, OSError, ValueError) as error:
                LOGGER.warning("Yahoo %s worker ended: %s", self.transport, error)
            finally:
                self.status = "disconnected"
            if os.environ.get("IST402_TEST_SINGLE_SUBSCRIPTION") == "1":
                return
            await asyncio.sleep(delay)
            delay = min(delay * 2, 300)

    async def _consume_worker(self) -> None:
        # Keep a deadline even if an HTTP call inside yfinance stalls.
        process = await asyncio.create_subprocess_exec(
            sys.executable, "-B", "-m", "backend.live_feed",
            stdout=asyncio.subprocess.PIPE,
            env={**os.environ, "IST402_YAHOO_TRANSPORT": self.transport},
            creationflags=subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0,
        )
        try:
            while True:
                line = await asyncio.wait_for(process.stdout.readline(), timeout=WORKER_TIMEOUT)
                if not line:
                    break
                event = json.loads(line)
                if event["type"] == "subscribed":
                    self.status = "awaiting quote"
                elif event["type"] == "stale":
                    self.status = "stale"
                elif event["type"] == "quote":
                    received = datetime.fromisoformat(event["received_at"])
                    _, created = await asyncio.to_thread(self.store.record, event["source"], received)
                    if created and self.on_recorded is not None:
                        await asyncio.to_thread(self.on_recorded)
                    self.source_time_ms = int(event["source"]["time"])
                    self.status = "connected"
        finally:
            if process.returncode is None:
                try:
                    process.kill()
                except ProcessLookupError:
                    pass
            await process.wait()


async def poll_worker() -> None:
    while True:
        try:
            quote = await asyncio.to_thread(read_quote, SYMBOL)
        except Exception as error:
            LOGGER.warning("Yahoo Finance HTTP request failed: %s", error)
            return
        received_at = datetime.now(timezone.utc)
        if quote_is_fresh(quote, received_at):
            event = {"type": "quote", "received_at": received_at.isoformat(), "source": quote}
        else:
            event = {"type": "stale"}
        print(json.dumps(event), flush=True)
        await asyncio.sleep(POLL_INTERVAL)


def valid_observation(message: dict) -> bool:
    if message.get("id") != SYMBOL:
        return False
    try:
        price = float(message["price"])
        timestamp = datetime.fromtimestamp(int(message["time"]) / 1000, timezone.utc)
        if not math.isfinite(price) or price <= 0 or timestamp.year < 1970:
            return False
        volume = message.get("day_volume")
        return volume is None or (str(volume).isdigit() and int(volume) >= 0)
    except (KeyError, ValueError, TypeError, OverflowError, OSError):
        return False


async def subscribe_worker() -> None:
    from yfinance import AsyncWebSocket

    def receive(message: dict) -> None:
        if not isinstance(message, dict) or not valid_observation(message):
            return
        received = datetime.now(timezone.utc)
        source = {**message, "time": int(message["time"]), "transport": WEBSOCKET_TRANSPORT}
        if quote_is_fresh(source, received):
            event = {"type": "quote", "received_at": received.isoformat(), "source": source}
        else:
            event = {"type": "stale"}
        print(json.dumps(event), flush=True)

    async with AsyncWebSocket(verbose=False) as client:
        await client.subscribe(SYMBOL)
        print(json.dumps({"type": "subscribed"}), flush=True)
        await client.listen(receive)


if __name__ == "__main__":
    transport = os.environ.get("IST402_YAHOO_TRANSPORT", WEBSOCKET_TRANSPORT).lower()
    asyncio.run(poll_worker() if transport == HTTP_TRANSPORT else subscribe_worker())
