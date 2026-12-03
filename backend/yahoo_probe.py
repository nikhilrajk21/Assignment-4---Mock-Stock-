"""Read Yahoo Finance's regular-market quote over HTTPS."""

import argparse
from datetime import datetime, timezone
import json
import math
from pathlib import Path
import subprocess
import sys

from backend.observations import ObservationStore


MAX_QUOTE_AGE = 120


def read_quote(symbol: str, timeout: float = 10) -> dict:
    from yfinance import Ticker

    ticker = Ticker(symbol)
    ticker.history(period="1d", interval="1m", timeout=timeout, raise_errors=True)
    return quote_from_metadata(symbol, ticker.get_history_metadata())


def quote_from_metadata(symbol: str, metadata: dict) -> dict:
    if metadata.get("symbol") != symbol:
        raise ValueError("Yahoo Finance did not return the requested symbol")
    stamp = metadata.get("regularMarketTime")
    if isinstance(stamp, datetime) and stamp.utcoffset() is not None:
        stamp = int(stamp.timestamp())
    price = metadata.get("regularMarketPrice")
    if type(stamp) is not int or stamp <= 0 or type(price) not in (int, float) or not math.isfinite(price) or price <= 0:
        raise ValueError("Yahoo Finance did not return a valid regular-market price and timestamp")
    quote = {"id": symbol, "time": stamp * 1000, "price": price, "transport": "http"}
    volume = metadata.get("regularMarketVolume")
    if type(volume) is int and volume >= 0:
        quote["day_volume"] = volume
    return quote


def quote_is_fresh(quote: dict, received_at: datetime) -> bool:
    age = received_at.timestamp() - quote["time"] / 1000
    return 0 <= age <= MAX_QUOTE_AGE


def probe(symbol: str, timeout: float, database: Path | None = None) -> int:
    try:
        quote = read_quote(symbol, timeout)
    except Exception as error:
        print(f"Yahoo Finance HTTP request failed: {error}", file=sys.stderr)
        return 1
    received_at = datetime.now(timezone.utc)
    fresh = quote_is_fresh(quote, received_at)
    observation_id = None
    if fresh and database is not None:
        observation_id, _ = ObservationStore(database).record(quote, received_at)
    print(json.dumps({
        "observation_id": observation_id,
        "received_at_utc": received_at.isoformat(),
        "fresh": fresh,
        "source": quote,
    }, indent=2))
    return 0 if fresh else 1


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("symbol", nargs="?", default="AAPL")
    parser.add_argument("--timeout", type=float, default=25)
    parser.add_argument("--database", type=Path, help="SQLite path for recording a fresh quote")
    args = parser.parse_args()
    if not 0 < args.timeout <= 120:
        parser.error("--timeout must be greater than 0 and at most 120 seconds")
    worker = (
        "import sys; from pathlib import Path; from backend.yahoo_probe import probe; "
        "raise SystemExit(probe(sys.argv[1], float(sys.argv[2]), Path(sys.argv[3]) if sys.argv[3] else None))"
    )
    try:
        result = subprocess.run(
            [sys.executable, "-B", "-c", worker, args.symbol.strip().upper(), str(args.timeout),
             str(args.database) if args.database else ""],
            timeout=args.timeout + 5, check=False,
        )
    except subprocess.TimeoutExpired:
        print("Yahoo Finance HTTP probe exceeded its deadline.", file=sys.stderr)
        raise SystemExit(1)
    raise SystemExit(result.returncode)
