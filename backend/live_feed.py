"""Record live Yahoo quotes and publish Nasdaq-session candle snapshots."""

import asyncio
from dataclasses import dataclass
from datetime import datetime, timezone
import json
import logging
import os
from pathlib import Path
import subprocess
import sys
from collections.abc import Callable

from backend.candles import aggregate_minutes
from backend.observations import DEFAULT_DATABASE, ObservationStore
from backend.timeframes import roll_up, trading_sessions
from backend.yahoo_probe import quote_is_fresh, read_quote

SYMBOL = "AAPL"
SOURCE = "Yahoo Finance"
POLL_INTERVAL = 30
WORKER_TIMEOUT = 60
LOGGER = logging.getLogger(__name__)


@dataclass
class LiveFeed:
    store: ObservationStore
    status: str = "disabled"
    on_recorded: Callable[[], None] | None = None

    @classmethod
    def from_environment(cls) -> "LiveFeed":
        path = os.environ.get("IST402_OBSERVATIONS_DB")
        return cls(ObservationStore(Path(path) if path else DEFAULT_DATABASE))

    def snapshot(self, symbol: str, timeframe: str) -> dict:
        cutoff = datetime.now(timezone.utc)
        observations = self.store.for_symbol(symbol)
        minutes = aggregate_minutes(observations, as_of=cutoff)
        rollups = roll_up(minutes, timeframe, trading_sessions(minutes), as_of=cutoff)
        return {
            "symbol": symbol,
            "timeframe": timeframe,
            "source": SOURCE,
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
        """Keep one isolated HTTP polling worker and back off on disconnect."""
        delay = POLL_INTERVAL
        while True:
            try:
                await self._consume_worker()
            except (TimeoutError, OSError, ValueError) as error:
                LOGGER.warning("Yahoo HTTP polling ended: %s", error)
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
            creationflags=subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0,
        )
        try:
            while True:
                line = await asyncio.wait_for(process.stdout.readline(), timeout=WORKER_TIMEOUT)
                if not line:
                    break
                event = json.loads(line)
                if event["type"] == "stale":
                    self.status = "stale"
                elif event["type"] == "quote":
                    received = datetime.fromisoformat(event["received_at"])
                    _, created = await asyncio.to_thread(self.store.record, event["source"], received)
                    if created and self.on_recorded is not None:
                        await asyncio.to_thread(self.on_recorded)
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


if __name__ == "__main__":
    asyncio.run(poll_worker())
